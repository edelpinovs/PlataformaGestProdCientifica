import { describe, expect, it } from "vitest";
import { ENTIDAD_RECONOCIMIENTO, resumenEliminacionReconocimiento } from "./auditoria";

describe("#378: resumen del borrado de un reconocimiento en la bitácora", () => {
  it("nombra el tipo, el id del reconocimiento y el código del profesor", () => {
    expect(resumenEliminacionReconocimiento("SNII", 12, "P-0001")).toBe(
      "Eliminó el reconocimiento SNII 12 del profesor con código P-0001.",
    );
    expect(resumenEliminacionReconocimiento("PRODEP", 5, "P-0002")).toBe(
      "Eliminó el reconocimiento PRODEP 5 del profesor con código P-0002.",
    );
  });

  it("no lleva correos ni otros datos: solo el tipo, el id y el código", () => {
    const resumen = resumenEliminacionReconocimiento("SNII", 1, "P-0001");
    expect(resumen).not.toMatch(/@/);
    // Todo lo variable del texto son el tipo, el id y el código; lo demás es fijo.
    expect(resumen).toBe("Eliminó el reconocimiento SNII 1 del profesor con código P-0001.");
  });

  it("anota una entidad distinta para SNII y para PRODEP", () => {
    expect(ENTIDAD_RECONOCIMIENTO.SNII).toBe("ReconocimientoSnii");
    expect(ENTIDAD_RECONOCIMIENTO.PRODEP).toBe("ReconocimientoProdep");
  });
});
