import { describe, expect, it } from "vitest";
import {
  configuracionDeFuentes,
  controlesEscaneo,
  ETIQUETA_CONFIGURACION,
  resumirFuentes,
  estaSinAvance,
  resumirTrabajos,
  sinAvanceDesde,
  textoAvance,
  TIEMPO_SIN_AVANCE_MS,
  VENTANA_DIAS,
  ventanaDesde,
  type ConteoPorEstado,
  type TrabajoResumen,
} from "./escaneo";
import { FUENTES_ESCANEO } from "@/modules/produccion/fuentes";
import { TIEMPO_RESERVA_MS } from "@/modules/produccion/lotes";

const AHORA = new Date("2026-11-23T12:00:00Z");
const haceDias = (n: number) => new Date(AHORA.getTime() - n * 24 * 60 * 60 * 1000);

const trabajo = (id: number, estado: TrabajoResumen["estado"], dias: number): TrabajoResumen => ({
  id,
  estado,
  avance: 0,
  total: 10,
  creadoEn: haceDias(dias),
  actualizadoEn: haceDias(dias),
});

const conteo = (estado: ConteoPorEstado["estado"], cantidad: number): ConteoPorEstado => ({ estado, _count: { _all: cantidad } });

describe("ventana de recientes", () => {
  it("empieza VENTANA_DIAS días antes de «ahora»", () => {
    expect(ventanaDesde(AHORA).getTime()).toBe(haceDias(VENTANA_DIAS).getTime());
  });
});

describe("escaneos sin avance", () => {
  const enProceso = (minutos: number) => ({
    estado: "EN_PROCESO" as const,
    actualizadoEn: new Date(AHORA.getTime() - minutos * 60 * 1000),
  });

  it("el límite es de 10 minutos y es el mismo valor que la reserva de Producción", () => {
    expect(TIEMPO_SIN_AVANCE_MS).toBe(TIEMPO_RESERVA_MS);
    expect(TIEMPO_SIN_AVANCE_MS).toBe(10 * 60 * 1000);
    expect(sinAvanceDesde(AHORA).getTime()).toBe(AHORA.getTime() - 10 * 60 * 1000);
  });

  it("un trabajo en proceso sin actualizarse más de 10 minutos está sin avance", () => {
    expect(estaSinAvance(enProceso(11), AHORA)).toBe(true);
    expect(estaSinAvance(enProceso(60 * 24), AHORA)).toBe(true);
  });

  it("a los 10 minutos justos o antes todavía avanza", () => {
    expect(estaSinAvance(enProceso(10), AHORA)).toBe(false);
    expect(estaSinAvance(enProceso(1), AHORA)).toBe(false);
  });

  it("solo aplica a los que están en proceso: pendiente, completado o fallido nunca están «sin avance»", () => {
    for (const estado of ["PENDIENTE", "COMPLETADO", "FALLIDO"] as const) {
      expect(estaSinAvance({ estado, actualizadoEn: haceDias(30) }, AHORA)).toBe(false);
    }
  });
});

describe("resumen de trabajos de escaneo", () => {
  it("sin trabajos no hay último ni conteos", () => {
    expect(resumirTrabajos({ ultimo: null, enCurso: 0, sinAvance: 0, ventana: [] })).toEqual({
      ultimo: null,
      enCurso: 0,
      sinAvance: 0,
      completados: 0,
      conIncidencias: 0,
    });
  });

  it("conserva el último trabajo y las cifras que calculó la base", () => {
    const ultimo = trabajo(3, "FALLIDO", 1);
    const r = resumirTrabajos({
      ultimo,
      enCurso: 2,
      sinAvance: 1,
      ventana: [conteo("COMPLETADO", 41), conteo("FALLIDO", 3)],
    });
    expect(r).toEqual({ ultimo, enCurso: 2, sinAvance: 1, completados: 41, conIncidencias: 3 });
  });

  it("los conteos no se limitan a un máximo de trabajos cargados", () => {
    const r = resumirTrabajos({ ultimo: null, enCurso: 0, sinAvance: 0, ventana: [conteo("COMPLETADO", 5000)] });
    expect(r.completados).toBe(5000);
  });

  it("un estado ausente de la ventana cuenta cero, y los pendientes o en proceso no se suman a completados", () => {
    const r = resumirTrabajos({
      ultimo: null,
      enCurso: 1,
      sinAvance: 0,
      ventana: [conteo("PENDIENTE", 1), conteo("EN_PROCESO", 2)],
    });
    expect(r.completados).toBe(0);
    expect(r.conIncidencias).toBe(0);
  });

  it("si llegaran dos grupos del mismo estado, se suman", () => {
    const r = resumirTrabajos({ ultimo: null, enCurso: 0, sinAvance: 0, ventana: [conteo("FALLIDO", 3), conteo("FALLIDO", 4)] });
    expect(r.conIncidencias).toBe(7);
  });
});

describe("resumen por fuente", () => {
  it("devuelve una fila por cada fuente de escaneo, aunque no tenga cortes", () => {
    const filas = resumirFuentes([], 40);
    expect(filas.map((f) => f.fuente)).toEqual(["ORCID", "OPENALEX", "SCOPUS", "CROSSREF", "GOOGLE_SCHOLAR"]);
    expect(filas.every((f) => f.profesoresConCorte === 0 && f.sinCorte === 40 && f.ultimaFecha === null)).toBe(true);
  });

  it("calcula los profesores activos que faltan por buscar", () => {
    const fecha = new Date("2026-11-20T00:00:00Z");
    const filas = resumirFuentes([{ fuente: "SCOPUS", profesores: 35, ultimaFecha: fecha }], 40);
    const scopus = filas.find((f) => f.fuente === "SCOPUS");
    expect(scopus).toMatchObject({ nombre: "Scopus", profesoresConCorte: 35, sinCorte: 5, ultimaFecha: fecha });
  });

  it("nunca devuelve un faltante negativo", () => {
    expect(resumirFuentes([{ fuente: "ORCID", profesores: 50, ultimaFecha: null }], 40)[0].sinCorte).toBe(0);
  });

  it("ignora cortes de fuentes que el escaneo no usa, como las capturas manuales", () => {
    const filas = resumirFuentes([{ fuente: "MANUAL", profesores: 9, ultimaFecha: AHORA }], 10);
    expect(filas.map((f) => f.fuente)).not.toContain("MANUAL");
  });
});

describe("texto de avance", () => {
  it("usa singular y plural", () => {
    expect(textoAvance(1, 1)).toBe("1 de 1 profesor revisado");
    expect(textoAvance(12, 40)).toBe("12 de 40 profesores revisados");
  });

  it("un lote vacío no divide ni muestra 0 de 0", () => {
    expect(textoAvance(0, 0)).toBe("Sin profesores en el lote");
  });
});

describe("controles de un escaneo (#279)", () => {
  it("permite cancelar solo lo pendiente o en proceso", () => {
    expect(controlesEscaneo("PENDIENTE")).toEqual({ cancelar: true, reintentar: false });
    expect(controlesEscaneo("EN_PROCESO")).toEqual({ cancelar: true, reintentar: false });
  });

  it("permite reintentar solo lo que falló o se canceló", () => {
    expect(controlesEscaneo("FALLIDO")).toEqual({ cancelar: false, reintentar: true });
    expect(controlesEscaneo("CANCELADO")).toEqual({ cancelar: false, reintentar: true });
  });

  it("un escaneo completado no ofrece ninguna acción", () => {
    expect(controlesEscaneo("COMPLETADO")).toEqual({ cancelar: false, reintentar: false });
  });
});

describe("configuración de las fuentes (#279)", () => {
  const sinNada = { scopus: { configurada: false, origen: "Sin configurar" }, serpapi: false, openalexClave: false, correoContacto: false };
  const porFuente = (datos: Parameters<typeof configuracionDeFuentes>[0]) => Object.fromEntries(configuracionDeFuentes(datos).map((f) => [f.fuente, f]));

  it("trae una fila por fuente, en el orden de Producción", () => {
    expect(configuracionDeFuentes(sinNada).map((f) => f.fuente)).toEqual([...FUENTES_ESCANEO]);
  });

  it("Scopus y Google Scholar necesitan clave: sin ella quedan sin configurar y dicen dónde se pone", () => {
    const f = porFuente(sinNada);
    expect(f.SCOPUS).toMatchObject({ estado: "sin-configurar" });
    expect(f.SCOPUS.detalle).toContain("Configurar Scopus");
    expect(f.GOOGLE_SCHOLAR).toMatchObject({ estado: "sin-configurar" });
    expect(f.GOOGLE_SCHOLAR.detalle).toContain("SerpAPI");
  });

  it("con las claves, quedan configuradas y Scopus dice su origen", () => {
    const f = porFuente({ scopus: { configurada: true, origen: "Aplicación" }, serpapi: true, openalexClave: true, correoContacto: true });
    expect(f.SCOPUS).toMatchObject({ estado: "configurada" });
    expect(f.SCOPUS.detalle).toContain("aplicación");
    expect(f.GOOGLE_SCHOLAR.estado).toBe("configurada");
    expect(f.OPENALEX.estado).toBe("configurada");
    expect(f.CROSSREF.estado).toBe("configurada");
  });

  it("OpenAlex y Crossref no necesitan clave: sin ella son opcionales, no una falta", () => {
    const f = porFuente(sinNada);
    expect(f.OPENALEX.estado).toBe("opcional");
    expect(f.CROSSREF.estado).toBe("opcional");
    expect(f.ORCID.estado).toBe("sin-clave");
  });

  it("si no se pudo leer la clave de Scopus no la da por sin configurar", () => {
    const f = porFuente({ ...sinNada, scopus: null });
    expect(f.SCOPUS.estado).toBe("no-comprobada");
    expect(f.SCOPUS.detalle).not.toContain("Sin la clave");
  });

  it("todos los estados tienen su texto en español", () => {
    expect(ETIQUETA_CONFIGURACION).toEqual({
      configurada: "Configurada",
      "sin-configurar": "Sin configurar",
      opcional: "Opcional, sin configurar",
      "sin-clave": "No necesita clave",
      "no-comprobada": "No se pudo comprobar",
    });
  });

  it("nunca incluye valores de claves: la función solo recibe si existen", () => {
    const filas = configuracionDeFuentes({ scopus: { configurada: true, origen: "Servidor" }, serpapi: true, openalexClave: true, correoContacto: true });
    expect(JSON.stringify(filas)).not.toMatch(/key|secret|token|@|=/i);
  });
});
