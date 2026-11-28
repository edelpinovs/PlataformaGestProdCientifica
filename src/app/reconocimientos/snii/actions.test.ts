import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  editarReconocimientoSnii,
  registrarReconocimientoSnii,
  registrarReconocimientoSniiEnModal,
} from "./actions";

const dobles = vi.hoisted(() => ({
  requireModulo: vi.fn(),
  profesor: { findUnique: vi.fn(), findFirst: vi.fn(), update: vi.fn() },
  reconocimientoSnii: { findMany: vi.fn(), findUnique: vi.fn(), create: vi.fn() },
  $transaction: vi.fn(),
}));
vi.mock("@/lib/auth/session", () => ({ requireModulo: dobles.requireModulo }));
vi.mock("@/lib/prisma", () => ({ prisma: dobles }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn(), RedirectType: { replace: "replace" } }));

function formulario(extra: Record<string, string> = {}) {
  const datos = new FormData();
  const base: Record<string, string> = {
    profesorId: "7", cvu: "123456", nivel: "NIVEL_1", tipoParticipacion: "RENOVACION",
    fechaInicio: "2026-01-01", fechaFin: "2026-12-31", ...extra,
  };
  for (const [clave, valor] of Object.entries(base)) datos.set(clave, valor);
  return datos;
}

const existente = { id: 1, inicio: new Date("2026-06-01T00:00:00.000Z"), fin: new Date("2027-05-31T00:00:00.000Z") };

describe("RF-007: traslape de periodos SNII según el resultado guardado", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    dobles.requireModulo.mockResolvedValue({ rol: "ADMINISTRADOR" });
    dobles.profesor.findUnique.mockResolvedValue({ id: 7, cvu: "123456" });
    dobles.profesor.findFirst.mockResolvedValue(null);
    dobles.reconocimientoSnii.findMany.mockResolvedValue([existente]);
    dobles.reconocimientoSnii.findUnique.mockResolvedValue({ convocatoriaId: null });
    dobles.$transaction.mockResolvedValue({ error: null });
  });

  it("regresa el error de renovación de Candidato al formulario de alta", async () => {
    const estado = await registrarReconocimientoSnii({}, formulario({ nivel: "CANDIDATO", tipoParticipacion: "RENOVACION" }));

    expect(estado).toMatchObject({
      error: "El nivel Candidato no admite renovación.",
      campo: "tipoParticipacion",
      valores: { nivel: "CANDIDATO", tipoParticipacion: "RENOVACION" },
    });
    expect(dobles.$transaction).not.toHaveBeenCalled();
  });

  it("regresa el error de renovación de Candidato al formulario de edición", async () => {
    const estado = await editarReconocimientoSnii({}, formulario({ id: "1", nivel: "CANDIDATO", tipoParticipacion: "RENOVACION" }));

    expect(estado).toMatchObject({
      error: "El nivel Candidato no admite renovación.",
      campo: "tipoParticipacion",
      valores: { nivel: "CANDIDATO", tipoParticipacion: "RENOVACION" },
    });
    expect(dobles.$transaction).not.toHaveBeenCalled();
  });

  it("un nivel aprobado que choca con otro periodo se rechaza", async () => {
    const estado = await registrarReconocimientoSnii({}, formulario());
    expect(estado.error).toMatch(/se traslapa/);
    expect(dobles.$transaction).not.toHaveBeenCalled();
  });

  it("NO_APROBADO en reconsideración se guarda como EN_RECONSIDERACION y también revisa el traslape", async () => {
    const estado = await registrarReconocimientoSnii({}, formulario({ nivel: "NO_APROBADO", enRecursoReconsideracion: "on" }));
    expect(dobles.reconocimientoSnii.findMany).toHaveBeenCalledOnce();
    expect(estado.error).toMatch(/se traslapa/);
    expect(dobles.$transaction).not.toHaveBeenCalled();
  });

  it("NO_APROBADO sin reconsideración no revisa el traslape", async () => {
    const estado = await registrarReconocimientoSnii({}, formulario({ nivel: "NO_APROBADO" }));
    expect(dobles.reconocimientoSnii.findMany).not.toHaveBeenCalled();
    expect(estado.error).toBeUndefined();
    expect(dobles.$transaction).toHaveBeenCalledOnce();
  });

  it("una alta correcta devuelve éxito confirmado para cerrar el modal", async () => {
    dobles.reconocimientoSnii.findMany.mockResolvedValue([]);
    const estado = await registrarReconocimientoSniiEnModal({}, formulario({
      fechaInicio: "2028-01-01",
      fechaFin: "2028-12-31",
    }));

    expect(estado).toEqual({ exito: "Se registró el reconocimiento SNII para el CVU 123456 correctamente." });
    expect(dobles.$transaction).toHaveBeenCalledOnce();
  });

  it("no devuelve éxito si falla el guardado", async () => {
    dobles.reconocimientoSnii.findMany.mockResolvedValue([]);
    dobles.$transaction.mockRejectedValue(new Error("Fallo de prueba"));

    await expect(registrarReconocimientoSniiEnModal({}, formulario({
      fechaInicio: "2028-01-01",
      fechaFin: "2028-12-31",
    }))).rejects.toThrow("Fallo de prueba");
    expect(dobles.$transaction).toHaveBeenCalledOnce();
  });

  it("conserva los datos capturados ante un error del servidor en el modal", async () => {
    const estado = await registrarReconocimientoSniiEnModal(
      {},
      formulario({ nivel: "CANDIDATO", tipoParticipacion: "RENOVACION", cvu: "654321" }),
    );

    expect(estado).toMatchObject({
      error: "El nivel Candidato no admite renovación.",
      campo: "tipoParticipacion",
      valores: {
        nivel: "CANDIDATO",
        tipoParticipacion: "RENOVACION",
        cvu: "654321",
        confirmarCambioCvu: "",
        enRecursoReconsideracion: "",
      },
    });
  });

  it("exige permiso antes de leer la base", async () => {
    dobles.requireModulo.mockRejectedValue(new Error("Sin permiso"));
    await expect(registrarReconocimientoSnii({}, formulario())).rejects.toThrow("Sin permiso");
    expect(dobles.profesor.findUnique).not.toHaveBeenCalled();
  });

  it("exige permiso al inicio del alta del modal", async () => {
    dobles.requireModulo.mockRejectedValue(new Error("Sin permiso"));
    await expect(registrarReconocimientoSniiEnModal({}, formulario())).rejects.toThrow("Sin permiso");
    expect(dobles.profesor.findUnique).not.toHaveBeenCalled();
  });
});
