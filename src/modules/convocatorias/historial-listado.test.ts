import { describe, expect, it } from "vitest";
import { analizarListado } from "@/lib/listados/consulta";
import { filtroHistorial, LISTADO_HISTORIAL, ordenHistorial } from "./historial-listado";

// Issue 113 (D-009): historial de cargas de Convocatorias paginado, con búsqueda, orden y filtros.
const consulta = (parametros: Record<string, string> = {}) => analizarListado(LISTADO_HISTORIAL, parametros);
const archivo = (texto: string) => ({ archivoRuta: { contains: texto, mode: "insensitive" } });
const dia = (texto: string) => new Date(`${texto}T00:00:00.000Z`);

describe("historial de cargas: orden", () => {
  it("por omisión, de la carga más reciente a la más antigua, con desempate por id", () => {
    expect(ordenHistorial(consulta().consulta)).toEqual([{ creadaEn: "desc" }, { id: "desc" }]);
  });

  it("ordena por convocatoria (año y luego programa) y por estado", () => {
    expect(ordenHistorial(consulta({ orden: "convocatoria", dir: "asc" }).consulta))
      .toEqual([{ convocatoria: { anio: "asc" } }, { convocatoria: { programa: "asc" } }, { id: "asc" }]);
    expect(ordenHistorial(consulta({ orden: "estado", dir: "desc" }).consulta)).toEqual([{ estado: "desc" }, { id: "desc" }]);
  });

  it("«Archivo» no ordena (la base no tiene el nombre que se ve) y otra columna se rechaza con un aviso en español", () => {
    for (const orden of ["archivo", "archivoRuta"]) {
      const invalida = consulta({ orden });
      expect(invalida.consulta.orden).toBe("fecha");
      expect(invalida.errores.orden).toBe("Ordena por una columna válida.");
    }
  });
});

describe("historial de cargas: búsqueda y filtros", () => {
  it("sin búsqueda ni filtros no restringe nada", () => {
    expect(filtroHistorial(consulta().consulta)).toEqual({});
  });

  it("cada palabra debe coincidir con el archivo, el programa, el año o el estado que se ven", () => {
    expect(filtroHistorial(consulta({ q: "snii 2026" }).consulta)).toEqual({
      AND: [
        { OR: [archivo("snii"), { convocatoria: { is: { programa: "SNII" } } }] },
        { OR: [{ convocatoria: { is: { anio: 2026 } } }, { creadaEn: { gte: dia("2026-01-01"), lt: dia("2027-01-01") } }] },
      ],
    });
    expect(filtroHistorial(consulta({ q: "revisión" }).consulta)).toEqual({
      AND: [{ OR: [archivo("revisión"), archivo("revision"), { estado: "EN_REVISION" }] }],
    });
  });

  it("un número no se compara con la ruta, que lleva una marca de tiempo que no se ve (revisión del PR 491)", () => {
    // «11» antes encontraba cualquier carga con 11 en la hora de su ruta; ahora no coincide con nada visible.
    expect(filtroHistorial(consulta({ q: "11" }).consulta)).toEqual({ AND: [{ OR: [] }] });
  });

  it("busca la fecha de carga por mes o día (aaaa-mm o aaaa-mm-dd)", () => {
    expect(filtroHistorial(consulta({ q: "2026-11" }).consulta)).toEqual({
      AND: [{ OR: [{ creadaEn: { gte: dia("2026-11-01"), lt: dia("2026-12-01") } }] }],
    });
    expect(filtroHistorial(consulta({ q: "2026-11-27" }).consulta)).toEqual({
      AND: [{ OR: [{ creadaEn: { gte: dia("2026-11-27"), lt: dia("2026-11-28") } }] }],
    });
  });

  it("compara el nombre del archivo como se guarda: sin acentos ni espacios", () => {
    expect(filtroHistorial(consulta({ q: "Resultados_Año" }).consulta)).toEqual({
      AND: [{ OR: [archivo("Resultados\\_Año"), archivo("resultados-ano")] }],
    });
  });

  it("escapa %, _ y \\ y no compara un texto que solo tiene símbolos", () => {
    expect(filtroHistorial(consulta({ q: "%" }).consulta)).toEqual({ AND: [{ OR: [archivo("\\%")] }] });
  });

  it("aplica los filtros de estado y programa, y avisa un valor que no existe", () => {
    expect(filtroHistorial(consulta({ estado: "CONFIRMADA", programa: "PRODEP" }).consulta))
      .toEqual({ estado: "CONFIRMADA", convocatoria: { is: { programa: "PRODEP" } } });
    const invalido = consulta({ estado: "BORRADA" });
    expect(filtroHistorial(invalido.consulta)).toEqual({});
    expect(invalido.errores.estado).toBe("Uno de los filtros tiene un valor que no existe.");
  });
});
