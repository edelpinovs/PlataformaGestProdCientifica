import { describe, expect, it } from "vitest";
import {
  aplicarCifras,
  avanceCalendario,
  contarArchivosDePrueba,
  contarDecisiones,
  contarModelos,
  fechaLarga,
  formatoMiles,
  leerResultadoVitest,
  textoEstadoPruebas,
} from "./wiki-cifras";

describe("aplicarCifras", () => {
  it("reemplaza el contenido de cada marca y conserva el resto del texto", () => {
    const entrada = "Hay <!-- cifra:pr -->115<!-- /cifra --> PR y <!-- cifra:pr -->1<!-- /cifra --> de nuevo.";
    const r = aplicarCifras(entrada, { pr: "339" });
    expect(r.texto).toBe("Hay <!-- cifra:pr -->339<!-- /cifra --> PR y <!-- cifra:pr -->339<!-- /cifra --> de nuevo.");
    expect(r.usadas).toEqual(["pr"]);
  });

  it("deja igual y avisa una marca sin cifra, en lugar de borrarla", () => {
    const r = aplicarCifras("<!-- cifra:otra -->7<!-- /cifra -->", { pr: "1" });
    expect(r.texto).toBe("<!-- cifra:otra -->7<!-- /cifra -->");
    expect(r.sinCifra).toEqual(["otra"]);
  });

  it("es idempotente", () => {
    const una = aplicarCifras("<!-- cifra:a -->0<!-- /cifra -->", { a: "5" }).texto;
    expect(aplicarCifras(una, { a: "5" }).texto).toBe(una);
  });

  it("un texto sin marcas no cambia", () => {
    expect(aplicarCifras("nada que cambiar", { a: "5" })).toEqual({ texto: "nada que cambiar", usadas: [], sinCifra: [] });
  });
});

describe("formatos", () => {
  it("separa los miles con coma", () => {
    expect(formatoMiles(1925)).toBe("1,925");
    expect(formatoMiles(66)).toBe("66");
  });

  it("escribe la fecha en español", () => {
    expect(fechaLarga(new Date("2026-11-29T10:00:00Z"))).toBe("29 de noviembre de 2026");
  });

  it("calcula la semana y los días a la integración", () => {
    const r = avanceCalendario(new Date("2026-11-12T12:00:00Z"), new Date("2026-09-08T00:00:00Z"), new Date("2026-12-09T00:00:00Z"));
    expect(r).toEqual({ semana: 10, totalSemanas: 14, diasParaIntegracion: 27 });
  });

  it("después de la integración los días quedan en cero", () => {
    expect(avanceCalendario(new Date("2026-12-20T00:00:00Z"), new Date("2026-09-08T00:00:00Z"), new Date("2026-12-09T00:00:00Z")).diasParaIntegracion).toBe(0);
  });
});

describe("conteos del repositorio", () => {
  const decisiones = [
    "| Id | Fecha |",
    "|---|---|",
    "| D-001 | 2026-09-01 | x | y | z | vigente |",
    "| D-002 | 2026-09-02 | x | y | z | pendiente |",
    "| D-010 | 2026-09-03 | x | y | z | reemplazada por D-011 |",
    "| D-011 | 2026-09-03 | x | y | z | vigente |",
  ].join("\n");

  it("cuenta decisiones por estado y la última", () => {
    expect(contarDecisiones(decisiones)).toEqual({ total: 4, ultima: 11, vigentes: 2, pendientes: 1 });
  });

  it("cuenta modelos del esquema, no enums ni comentarios", () => {
    expect(contarModelos("// model Falso {\nmodel A {\n}\nenum B {\n}\nmodel C {\n}\n")).toBe(2);
  });

  it("cuenta solo archivos de prueba", () => {
    expect(contarArchivosDePrueba(["a.test.ts", "b.test.tsx", "c.ts", "d.test.ts.bak"])).toBe(2);
  });
});

describe("resultado de las pruebas", () => {
  it("lee los totales de Vitest", () => {
    expect(leerResultadoVitest(JSON.stringify({ numTotalTests: 10, numPassedTests: 9, testResults: [{}, {}] }))).toEqual({ total: 10, verdes: 9, archivos: 2 });
  });

  it("rechaza una salida sin totales", () => {
    expect(() => leerResultadoVitest("{}")).toThrow("totales esperados");
  });

  it("no dice «todas en verde» si algo falla", () => {
    expect(textoEstadoPruebas(10, 10)).toBe("todas en verde");
    expect(textoEstadoPruebas(10, 9)).toBe("1 falla");
    expect(textoEstadoPruebas(10, 7)).toBe("3 fallan");
  });
});
