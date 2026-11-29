import { describe, expect, it } from "vitest";
import {
  entradaCambioLider,
  entradasDeEdicion,
  revisarFechaEfectiva,
  textoHistorial,
} from "./historial";

const hoy = new Date("2026-11-29T18:00:00.000Z");

describe("fecha efectiva del historial (D-310)", () => {
  it("sin fecha usa hoy", () => {
    const resultado = revisarFechaEfectiva("", hoy);
    expect(resultado).toEqual({ ok: true, fecha: new Date("2026-11-29T00:00:00.000Z") });
  });

  it("acepta una fecha pasada", () => {
    const resultado = revisarFechaEfectiva("2026-01-15", hoy);
    expect(resultado).toEqual({ ok: true, fecha: new Date("2026-01-15T00:00:00.000Z") });
  });

  it("rechaza una fecha futura y una imposible, en español", () => {
    expect(revisarFechaEfectiva("2026-12-01", hoy)).toEqual({
      ok: false,
      error: "La fecha del cambio no puede ser posterior a hoy.",
    });
    expect(revisarFechaEfectiva("2026-02-31", hoy)).toEqual({
      ok: false,
      error: "Indica una fecha válida.",
    });
    expect(revisarFechaEfectiva("ayer", hoy)).toEqual({
      ok: false,
      error: "Indica una fecha válida.",
    });
  });
});

describe("entradas del historial (D-310)", () => {
  const fecha = new Date("2026-03-01T00:00:00.000Z");

  it("editar el integrante es una baja y una alta con la misma fecha", () => {
    expect(entradasDeEdicion(4, 8, fecha)).toEqual([
      { tipo: "BAJA_INTEGRANTE", profesorId: 4, liderAnteriorId: null, fechaEfectiva: fecha },
      { tipo: "ALTA_INTEGRANTE", profesorId: 8, liderAnteriorId: null, fechaEfectiva: fecha },
    ]);
  });

  it("editar sin cambiar de persona no genera entradas", () => {
    expect(entradasDeEdicion(4, 4, fecha)).toEqual([]);
  });

  it("el texto nombra el alta, la baja y el cambio de líder", () => {
    expect(textoHistorial("ALTA_INTEGRANTE", "López Ana (TC01)", null)).toBe("Alta de López Ana (TC01)");
    expect(textoHistorial("BAJA_INTEGRANTE", null, null)).toBe("Baja de una persona que ya no está en el directorio");
    expect(textoHistorial("CAMBIO_LIDER", "López Ana (TC01)", null)).toBe("De sin líder a López Ana (TC01)");
    expect(textoHistorial("CAMBIO_LIDER", null, "López Ana (TC01)")).toBe("De López Ana (TC01) a sin líder");
  });

  it("designar, cambiar y quitar líder quedan como cambio de líder", () => {
    expect(entradaCambioLider(8, null, fecha).tipo).toBe("CAMBIO_LIDER");
    expect(entradaCambioLider(8, 4, fecha)).toMatchObject({ profesorId: 8, liderAnteriorId: 4 });
    expect(entradaCambioLider(null, 4, fecha)).toMatchObject({ profesorId: null, liderAnteriorId: 4 });
  });
});
