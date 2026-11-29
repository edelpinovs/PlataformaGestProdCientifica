import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Pantalla «Control del escaneo»: el panel de configuración de las fuentes (issue 279) muestra si cada
// clave existe, nunca su valor. Datos ficticios; la base y Producción son dobles.
const dobles = vi.hoisted(() => ({
  requireModulo: vi.fn(),
  estadoScopus: vi.fn(),
  job: { findMany: vi.fn(), count: vi.fn(), groupBy: vi.fn() },
  corte: { groupBy: vi.fn() },
  profesor: { count: vi.fn() },
}));

vi.mock("@/lib/auth/session", () => ({ requireModulo: dobles.requireModulo }));
vi.mock("@/lib/prisma", () => ({ prisma: { job: dobles.job, corteEscaneo: dobles.corte, profesor: dobles.profesor } }));
vi.mock("@/app/produccion/configuracion-scopus", () => ({ estadoConfiguracionScopus: dobles.estadoScopus }));
vi.mock("@/app/produccion/trabajos", () => ({ TIPOS_ESCANEO: ["MANUAL"] }));
vi.mock("@/app/produccion/control-busqueda", () => ({ ControlBusqueda: () => null }));

import EscaneoPage from "./page";

// Junta los textos de un árbol de elementos de React recorriendo solo `props`.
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

beforeEach(() => {
  vi.resetAllMocks();
  vi.unstubAllEnvs();
  vi.stubEnv("SERPAPI_API_KEY", "");
  vi.stubEnv("OPENALEX_API_KEY", "");
  vi.stubEnv("CROSSREF_MAILTO", "");
  vi.stubEnv("OPENALEX_EMAIL", "");
  dobles.requireModulo.mockResolvedValue({ correo: "admin@ejemplo.mx", rol: "ADMINISTRADOR" });
  dobles.job.findMany.mockResolvedValue([]);
  dobles.job.count.mockResolvedValue(0);
  dobles.job.groupBy.mockResolvedValue([]);
  dobles.corte.groupBy.mockResolvedValue([]);
  dobles.profesor.count.mockResolvedValue(0);
  dobles.estadoScopus.mockResolvedValue({ configurada: true, origen: "Aplicación", protegida: true });
});
afterEach(() => vi.unstubAllEnvs());

describe("control del escaneo: configuración de las fuentes (issue 279)", () => {
  it("muestra una fila por fuente con su estado", async () => {
    const html = texto(await EscaneoPage());
    expect(html).toContain("Configuración de las fuentes");
    for (const nombre of ["ORCID", "OpenAlex", "Scopus", "Crossref", "Google Scholar"]) expect(html).toContain(nombre);
    expect(html).toContain("Configurada"); // Scopus
    expect(html).toContain("Sin configurar"); // Google Scholar sin SerpAPI
    expect(html).toContain("No necesita clave");
    expect(html).toContain("Opcional, sin configurar");
  });

  it("con las variables puestas dice que existen, sin mostrar su valor", async () => {
    vi.stubEnv("SERPAPI_API_KEY", "serp-valor-secreto-111");
    vi.stubEnv("OPENALEX_API_KEY", "oa-valor-secreto-222");
    vi.stubEnv("CROSSREF_MAILTO", "contacto-secreto@ejemplo.test");
    const html = texto(await EscaneoPage());
    expect(html).not.toContain("Sin configurar");
    expect(html).not.toContain("Opcional, sin configurar");
    for (const secreto of ["serp-valor-secreto-111", "oa-valor-secreto-222", "contacto-secreto@ejemplo.test"]) {
      expect(html).not.toContain(secreto);
    }
  });

  it("un correo de contacto solo con espacios cuenta como no configurado", async () => {
    vi.stubEnv("CROSSREF_MAILTO", "   ");
    expect(texto(await EscaneoPage())).toContain("Opcional, sin configurar");
  });

  it("si falla la lectura de la clave de Scopus, la página sigue y no la da por sin configurar", async () => {
    dobles.estadoScopus.mockRejectedValue(new Error("clave ilegible: secreto-333"));
    const html = texto(await EscaneoPage());
    expect(html).toContain("No se pudo comprobar");
    expect(html).not.toContain("secreto-333");
  });

  it("sigue enlazando a «Configurar Scopus»: la configuración no se mueve de Producción", async () => {
    const html = texto(await EscaneoPage());
    expect(html).toContain("Configurar Scopus");
    expect(html).toContain("/produccion/configuracion");
  });

  it("exige el permiso del módulo antes de consultar nada", async () => {
    dobles.requireModulo.mockRejectedValue(new Error("Sin permiso"));
    await expect(EscaneoPage()).rejects.toThrow("Sin permiso");
    expect(dobles.job.findMany).not.toHaveBeenCalled();
    expect(dobles.estadoScopus).not.toHaveBeenCalled();
  });
});
