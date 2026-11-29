import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// La página de estado del sistema responde siempre dentro del tiempo límite, aunque la base no conteste
// (issue 279): el ping y la lectura de la clave de Scopus, que usa la misma base, tienen el mismo límite.
const dobles = vi.hoisted(() => ({
  requireModulo: vi.fn(),
  estadoScopus: vi.fn(),
  queryRaw: vi.fn(),
  listarArchivos: vi.fn(),
  peticion: vi.fn(),
}));

vi.mock("@/lib/auth/session", () => ({ requireModulo: dobles.requireModulo }));
vi.mock("@/lib/prisma", () => ({ prisma: { $queryRaw: dobles.queryRaw } }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ storage: { from: () => ({ list: dobles.listarArchivos }) } }),
}));
vi.mock("@/app/produccion/configuracion-scopus", () => ({ estadoConfiguracionScopus: dobles.estadoScopus }));

import { LIMITE_COMPROBACION_MS, LIMITE_FUENTES_MS } from "@/modules/administracion/sistema";
import SistemaPage from "./page";

// Junta los textos de un árbol de elementos de React recorriendo solo `props` (el `type` puede ser circular).
function texto(nodo: unknown, salida: string[] = []): string {
  if (typeof nodo === "string" || typeof nodo === "number") salida.push(String(nodo));
  else if (Array.isArray(nodo)) nodo.forEach((hijo) => texto(hijo, salida));
  else if (nodo && typeof nodo === "object" && "props" in nodo) {
    const props = (nodo as { props: Record<string, unknown> }).props;
    for (const valor of Object.values(props)) {
      if (typeof valor === "object" || typeof valor === "string") texto(valor, salida);
    }
  }
  return salida.join(" ");
}

const colgada = () => new Promise<never>(() => {});

beforeEach(() => {
  vi.resetAllMocks();
  dobles.requireModulo.mockResolvedValue({ correo: "admin@ejemplo.mx", rol: "ADMINISTRADOR" });
  dobles.queryRaw.mockResolvedValue([{ "?column?": 1 }]);
  dobles.estadoScopus.mockResolvedValue({ configurada: true, origen: "Aplicación", protegida: true });
  dobles.listarArchivos.mockResolvedValue({ data: [], error: null });
  dobles.peticion.mockResolvedValue({ status: 200, body: null });
  vi.stubGlobal("fetch", dobles.peticion);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("página de estado del sistema", () => {
  it("con todo sano muestra los servicios como funcionando", async () => {
    const html = texto(await SistemaPage());
    expect(html).toContain("Responde");
    expect(html).toContain("Configurada");
    expect(html).toContain("Activa");
    expect(html).not.toContain("No se pudo comprobar");
    expect(html).not.toContain("No responde");
    for (const nombre of ["Almacenamiento de archivos", "Fuentes externas", "Crossref", "OpenAlex", "ORCID"]) expect(html).toContain(nombre);
    expect(html).toContain("Scopus y Google Scholar no se consultan");
  });

  it("comprueba el almacenamiento en solo lectura: una lista de un archivo, sin escribir ni borrar", async () => {
    await SistemaPage();
    expect(dobles.listarArchivos).toHaveBeenCalledExactlyOnceWith("", { limit: 1 });
  });

  it("si el almacenamiento falla lo dice sin mostrar el mensaje de la librería", async () => {
    dobles.listarArchivos.mockResolvedValue({ data: null, error: { message: "clave-secreta-xyz inválida" } });
    const html = texto(await SistemaPage());
    expect(html).toContain("No se pudo conectar");
    expect(html).toContain("Sin él no se pueden cargar resultados oficiales");
    expect(html).not.toContain("clave-secreta-xyz");
  });

  it("consulta solo las fuentes públicas, sin claves, y nunca Scopus ni Google Scholar", async () => {
    await SistemaPage();
    const urls = dobles.peticion.mock.calls.map(([url]) => String(url));
    expect(urls).toHaveLength(3);
    expect(urls.join(" ")).not.toMatch(/elsevier|serpapi|scholar|key|apikey|token/i);
    for (const [, opciones] of dobles.peticion.mock.calls) expect(opciones.headers).toEqual({ Accept: "application/json" });
  });

  it("una fuente que contesta con error se marca «No responde» con su código, y las demás siguen bien", async () => {
    dobles.peticion
      .mockResolvedValueOnce({ status: 200, body: null })
      .mockResolvedValueOnce({ status: 503, body: null })
      .mockResolvedValueOnce({ status: 200, body: null });
    const html = texto(await SistemaPage());
    expect(html).toContain("Respondió con un error (código 503)");
    expect(html.match(/No responde/g)).toHaveLength(1);
  });

  it("si una fuente no contesta, la página espera su límite y lo dice; un fallo no muestra su mensaje", async () => {
    vi.useFakeTimers();
    dobles.peticion
      .mockImplementationOnce((_url: string, { signal }: { signal: AbortSignal }) =>
        new Promise((_, rechazar) => signal.addEventListener("abort", () => rechazar(new Error("http://x?apikey=secreto-9")))))
      .mockRejectedValueOnce(new Error("http://x?apikey=secreto-9"))
      .mockResolvedValueOnce({ status: 200, body: null });
    const pendiente = SistemaPage();
    await vi.advanceTimersByTimeAsync(LIMITE_FUENTES_MS);
    const html = texto(await pendiente);
    expect(html).toContain("No respondió en 4 segundos");
    expect(html).toContain("No se pudo conectar");
    expect(html).not.toContain("secreto-9");
  });

  it("si la base no contesta, responde al pasar el límite y lo dice", async () => {
    vi.useFakeTimers();
    dobles.queryRaw.mockReturnValue(colgada());
    const pendiente = SistemaPage();
    await vi.advanceTimersByTimeAsync(LIMITE_COMPROBACION_MS);
    const html = texto(await pendiente);
    expect(html).toContain("No responde");
    expect(html).toContain("No respondió en 3 segundos");
  });

  it("si la base y la lectura de la clave de Scopus no contestan, la página igual responde al pasar el límite", async () => {
    vi.useFakeTimers();
    dobles.queryRaw.mockReturnValue(colgada());
    dobles.estadoScopus.mockReturnValue(colgada());
    let terminada = false;
    const pendiente = SistemaPage().then((p) => {
      terminada = true;
      return p;
    });
    await vi.advanceTimersByTimeAsync(LIMITE_COMPROBACION_MS - 1);
    expect(terminada).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    const html = texto(await pendiente);
    expect(html).toContain("No respondió en 3 segundos");
    expect(html).toContain("No se pudo comprobar");
  });

  it("si falla la lectura de la clave de Scopus no la da por «sin configurar» ni muestra el error", async () => {
    dobles.estadoScopus.mockRejectedValue(new Error("clave ilegible: secreto-123"));
    const html = texto(await SistemaPage());
    expect(html).toContain("No se pudo comprobar");
    expect(html).not.toContain("Sin configurar");
    expect(html).not.toContain("secreto-123");
  });

  it("exige el permiso del módulo antes de consultar nada", async () => {
    dobles.requireModulo.mockRejectedValue(new Error("Sin permiso"));
    await expect(SistemaPage()).rejects.toThrow("Sin permiso");
    expect(dobles.queryRaw).not.toHaveBeenCalled();
    expect(dobles.estadoScopus).not.toHaveBeenCalled();
  });
});
