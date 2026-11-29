import { afterEach, describe, expect, it, vi } from "vitest";
import {
  comprobarFuente,
  comprobarServicio,
  detalleComprobacion,
  esperarConLimite,
  FUENTES_COMPROBABLES,
  LIMITE_COMPROBACION_MS,
  LIMITE_FUENTES_MS,
  nombreEntorno,
  versionCorta,
} from "./sistema";

describe("comprobación de servicios", () => {
  it("mide el tiempo de respuesta", async () => {
    const tiempos = [100, 142.4];
    const r = await comprobarServicio(async () => "ok", () => tiempos.shift() ?? 0);
    expect(r).toEqual({ responde: true, agotado: false, milisegundos: 42 });
  });

  it("un fallo se vuelve «no responde» y no propaga el error ni su mensaje", async () => {
    const r = await comprobarServicio(async () => {
      throw new Error("postgres://usuario:secreto@servidor");
    });
    expect(r.responde).toBe(false);
    expect(JSON.stringify(r)).not.toContain("secreto");
  });

  it("un fallo rápido no cuenta como tiempo agotado", async () => {
    const r = await comprobarServicio(async () => {
      throw new Error("conexión rechazada");
    });
    expect(r).toMatchObject({ responde: false, agotado: false });
  });

  describe("tiempo límite", () => {
    afterEach(() => vi.useRealTimers());

    it("el límite predeterminado es de 3 segundos", () => {
      expect(LIMITE_COMPROBACION_MS).toBe(3000);
    });

    it("si el servicio no contesta, responde «no responde» al pasar el límite sin esperarlo", async () => {
      vi.useFakeTimers();
      const sinRespuesta = () => new Promise<never>(() => {});
      const pendiente = comprobarServicio(sinRespuesta);
      await vi.advanceTimersByTimeAsync(LIMITE_COMPROBACION_MS - 1);
      let terminado = false;
      void pendiente.then(() => (terminado = true));
      await Promise.resolve();
      expect(terminado).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      expect(await pendiente).toMatchObject({ responde: false, agotado: true });
    });

    it("un servicio que contesta a tiempo no deja un temporizador pendiente", async () => {
      vi.useFakeTimers();
      const r = await comprobarServicio(async () => "ok");
      expect(r).toMatchObject({ responde: true, agotado: false });
      expect(vi.getTimerCount()).toBe(0);
    });

    it("acepta otro límite", async () => {
      vi.useFakeTimers();
      const pendiente = comprobarServicio(() => new Promise<never>(() => {}), undefined, 500);
      await vi.advanceTimersByTimeAsync(500);
      expect(await pendiente).toMatchObject({ responde: false, agotado: true });
    });

    it("un ping que lanza de inmediato (antes de devolver una promesa) también es «no responde»", async () => {
      const r = await comprobarServicio(() => {
        throw new Error("falla síncrona con secreto");
      });
      expect(r).toMatchObject({ responde: false, agotado: false });
      expect(JSON.stringify(r)).not.toContain("secreto");
    });
  });

  describe("esperar con límite", () => {
    afterEach(() => vi.useRealTimers());

    it("devuelve el valor si llega a tiempo, sin dejar un temporizador pendiente", async () => {
      vi.useFakeTimers();
      expect(await esperarConLimite(async () => 42)).toEqual({ ok: true, valor: 42 });
      expect(vi.getTimerCount()).toBe(0);
    });

    it("pasado el límite devuelve ok: false y agotado, sin esperar a la tarea", async () => {
      vi.useFakeTimers();
      const pendiente = esperarConLimite(() => new Promise<never>(() => {}));
      await vi.advanceTimersByTimeAsync(LIMITE_COMPROBACION_MS);
      expect(await pendiente).toEqual({ ok: false, agotado: true });
    });

    it("un fallo rápido devuelve ok: false sin agotado y sin propagar el mensaje", async () => {
      const r = await esperarConLimite(async () => {
        throw new Error("clave ilegible: secreto-123");
      });
      expect(r).toEqual({ ok: false, agotado: false });
      expect(JSON.stringify(r)).not.toContain("secreto");
    });

    it("una tarea que lanza de forma síncrona también devuelve ok: false", async () => {
      expect(
        await esperarConLimite(() => {
          throw new Error("síncrona");
        }),
      ).toEqual({ ok: false, agotado: false });
    });
  });

  it("nunca devuelve un tiempo negativo", async () => {
    const tiempos = [50, 40];
    expect((await comprobarServicio(async () => 1, () => tiempos.shift() ?? 0)).milisegundos).toBe(0);
  });
});

describe("entorno y versión", () => {
  it("traduce el entorno de Vercel y cae en Local", () => {
    expect(nombreEntorno("production")).toBe("Producción");
    expect(nombreEntorno("preview")).toBe("Vista previa");
    expect(nombreEntorno("development")).toBe("Desarrollo");
    expect(nombreEntorno(undefined)).toBe("Local");
    expect(nombreEntorno("otro")).toBe("Local");
  });

  it("acorta el commit o devuelve null si no hay", () => {
    expect(versionCorta("0123456789abcdef")).toBe("0123456");
    expect(versionCorta("  ")).toBeNull();
    expect(versionCorta(undefined)).toBeNull();
  });
});

describe("fuentes externas (issue 279)", () => {
  afterEach(() => vi.useRealTimers());

  it("solo consulta fuentes públicas, por https y sin parámetros de clave", () => {
    expect(FUENTES_COMPROBABLES.map((f) => f.nombre)).toEqual(["Crossref", "OpenAlex", "ORCID"]);
    for (const fuente of FUENTES_COMPROBABLES) {
      expect(fuente.url.startsWith("https://")).toBe(true);
      expect(fuente.url).not.toMatch(/key|token|secret|elsevier|serpapi/i);
    }
  });

  it("un código 2xx es «responde» y mide el tiempo", async () => {
    const tiempos = [10, 95.6];
    const r = await comprobarFuente("https://x.test", async () => ({ status: 200 }), () => tiempos.shift() ?? 0);
    expect(r).toEqual({ responde: true, agotado: false, codigo: 200, milisegundos: 86 });
  });

  it("un código de error es «no responde» pero conserva el código y no cuenta como tiempo agotado", async () => {
    for (const status of [301, 404, 429, 500, 503]) {
      expect(await comprobarFuente("https://x.test", async () => ({ status }))).toMatchObject({ responde: false, agotado: false, codigo: status });
    }
  });

  it("un fallo se vuelve «no responde» sin propagar su mensaje", async () => {
    const r = await comprobarFuente("https://x.test", async () => {
      throw new Error("https://x.test?apikey=secreto");
    });
    expect(r).toMatchObject({ responde: false, agotado: false });
    expect(r.codigo).toBeUndefined();
    expect(JSON.stringify(r)).not.toContain("secreto");
  });

  it("pasado el límite cancela la petición y lo marca como tiempo agotado", async () => {
    vi.useFakeTimers();
    let cancelada = false;
    const pendiente = comprobarFuente("https://x.test", (_url, { signal }) =>
      new Promise((_, rechazar) => signal.addEventListener("abort", () => { cancelada = true; rechazar(new Error("abortada")); })));
    await vi.advanceTimersByTimeAsync(LIMITE_FUENTES_MS - 1);
    expect(cancelada).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(cancelada).toBe(true);
    expect(await pendiente).toMatchObject({ responde: false, agotado: true });
    expect(vi.getTimerCount()).toBe(0);
  });

  it("pide JSON y descarta el cuerpo de la respuesta", async () => {
    const cancelar = vi.fn().mockResolvedValue(undefined);
    const peticion = vi.fn(async () => ({ status: 200, body: { cancel: cancelar } }));
    await comprobarFuente("https://x.test", peticion);
    expect(peticion).toHaveBeenCalledWith("https://x.test", expect.objectContaining({ headers: { Accept: "application/json" } }));
    expect(cancelar).toHaveBeenCalledOnce();
  });

  it("el límite de las fuentes es de 4 segundos, más amplio que el de la base", () => {
    expect(LIMITE_FUENTES_MS).toBe(4000);
    expect(LIMITE_FUENTES_MS).toBeGreaterThan(LIMITE_COMPROBACION_MS);
  });

  it("redacta el detalle en español para cada caso", () => {
    expect(detalleComprobacion({ responde: true, agotado: false, milisegundos: 120, codigo: 200 }, 4000)).toBe("Respuesta en 120 ms.");
    expect(detalleComprobacion({ responde: false, agotado: true, milisegundos: 4000 }, 4000)).toBe("No respondió en 4 segundos.");
    expect(detalleComprobacion({ responde: false, agotado: false, milisegundos: 30, codigo: 503 }, 4000)).toBe("Respondió con un error (código 503).");
    expect(detalleComprobacion({ responde: false, agotado: false, milisegundos: 30 }, 4000)).toBe("No se pudo conectar.");
  });
});
