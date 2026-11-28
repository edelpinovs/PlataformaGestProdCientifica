import { describe, expect, it } from "vitest";
import { esModificable, ETIQUETA_RESULTADO_OFICIAL, EXPLICACION_RESULTADO_OFICIAL } from "./resultado-oficial";

describe("issue 439: reconocimientos que vienen de una convocatoria", () => {
  it("solo los capturados a mano admiten Editar y Eliminar", () => {
    expect(esModificable({ convocatoriaId: null })).toBe(true);
    expect(esModificable({ convocatoriaId: 3 })).toBe(false);
  });

  it("explica en español por qué no se modifican", () => {
    expect(ETIQUETA_RESULTADO_OFICIAL).toBe("Resultado oficial");
    expect(EXPLICACION_RESULTADO_OFICIAL).toBe(
      "Viene del resultado oficial de una convocatoria; no se edita ni se elimina aquí.",
    );
  });
});
