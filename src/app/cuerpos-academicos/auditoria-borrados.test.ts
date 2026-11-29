import { beforeEach, describe, expect, it, vi } from "vitest";
import { eliminarCuerpo } from "./actions";
import { eliminarLgac, quitarIntegrante } from "./[id]/actions";

// #379: borrar un cuerpo, una LGAC o un integrante deja constancia en la misma transacción.

const dobles = vi.hoisted(() => ({
  requireModulo: vi.fn(),
  revalidatePath: vi.fn(),
  redirect: vi.fn(),
  $transaction: vi.fn(),
  auditoria: { create: vi.fn() },
  cuerpoAcademico: { findUnique: vi.fn(), deleteMany: vi.fn(), updateMany: vi.fn() },
  integranteCa: { findMany: vi.fn(), deleteMany: vi.fn() },
  historialCa: { createMany: vi.fn() },
  profesor: { findUnique: vi.fn() },
  lgac: { findFirst: vi.fn(), findMany: vi.fn(), deleteMany: vi.fn() },
}));
vi.mock("@/lib/auth/session", () => ({ requireModulo: dobles.requireModulo }));
vi.mock("@/lib/prisma", () => ({ prisma: dobles }));
vi.mock("next/cache", () => ({ revalidatePath: dobles.revalidatePath }));
vi.mock("next/navigation", () => ({ redirect: dobles.redirect, RedirectType: { replace: "replace" } }));

const actor = { id: "11111111-1111-4111-8111-111111111111", correo: "admin@ejemplo.mx", rol: "ADMINISTRADOR" };

function formulario(campos: Record<string, string>) {
  const datos = new FormData();
  for (const [campo, valor] of Object.entries(campos)) datos.set(campo, valor);
  return datos;
}

const integrante = {
  profesorId: 4,
  profesor: {
    id: 4,
    nombres: "Ana",
    apellidos: "López",
    codigo: "TC01",
    tipoContratacion: "TIEMPO_COMPLETO",
    estatusLaboral: "ACTIVO",
    reconocimientosProdep: [],
  },
};

describe("bitácora de borrados de cuerpos académicos (#379)", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    dobles.requireModulo.mockResolvedValue(actor);
    dobles.$transaction.mockImplementation(async (cb: (tx: typeof dobles) => unknown) => cb(dobles));
    dobles.auditoria.create.mockResolvedValue({});
    dobles.lgac.findMany.mockResolvedValue([]);
    dobles.cuerpoAcademico.updateMany.mockResolvedValue({ count: 0 });
  });

  it("al eliminar un cuerpo guarda la clave y el id, sin el nombre", async () => {
    dobles.cuerpoAcademico.findUnique.mockResolvedValue({
      clave: "CA-01",
      nombre: "Cuerpo de ejemplo",
      _count: { integrantes: 0, lgacs: 0 },
    });
    dobles.cuerpoAcademico.deleteMany.mockResolvedValue({ count: 1 });

    await eliminarCuerpo({}, formulario({ id: "7" }));

    expect(dobles.$transaction).toHaveBeenCalledTimes(1);
    expect(dobles.auditoria.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        actorId: actor.id,
        actorCorreo: actor.correo,
        modulo: "cuerpos-academicos",
        accion: "registro.eliminado",
        entidad: "CuerpoAcademico",
        entidadId: "7",
        resumen: "Eliminó el cuerpo académico «CA-01» (id 7).",
      }),
    });
    expect(dobles.auditoria.create.mock.calls[0][0].data.resumen).not.toContain("Cuerpo de ejemplo");
  });

  it("si el cuerpo tiene integrantes no deja registro", async () => {
    dobles.cuerpoAcademico.findUnique.mockResolvedValue({
      clave: "CA-01",
      nombre: "Cuerpo de ejemplo",
      _count: { integrantes: 2, lgacs: 0 },
    });

    const resultado = await eliminarCuerpo({}, formulario({ id: "7" }));

    expect(resultado.error).toBeTruthy();
    expect(dobles.$transaction).not.toHaveBeenCalled();
    expect(dobles.auditoria.create).not.toHaveBeenCalled();
  });

  it("si no se borró el cuerpo no deja registro", async () => {
    dobles.cuerpoAcademico.findUnique
      .mockResolvedValueOnce({ clave: "CA-01", nombre: "Cuerpo", _count: { integrantes: 0, lgacs: 0 } })
      .mockResolvedValueOnce({ nombre: "Cuerpo", _count: { integrantes: 1, lgacs: 0 } });
    dobles.cuerpoAcademico.deleteMany.mockResolvedValue({ count: 0 });

    await eliminarCuerpo({}, formulario({ id: "7" }));

    expect(dobles.auditoria.create).not.toHaveBeenCalled();
  });

  it("al quitar un integrante guarda la clave del cuerpo y el código, sin el nombre", async () => {
    dobles.integranteCa.findMany.mockResolvedValue([integrante]);
    dobles.integranteCa.deleteMany.mockResolvedValue({ count: 1 });
    dobles.cuerpoAcademico.findUnique.mockResolvedValue({ clave: "CA-01", liderId: null });
    dobles.profesor.findUnique.mockResolvedValue({ codigo: "TC01" });

    await quitarIntegrante({}, formulario({ cuerpoId: "3", id: "4" }));

    expect(dobles.auditoria.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        modulo: "cuerpos-academicos",
        accion: "registro.eliminado",
        entidad: "IntegranteCa",
        entidadId: "3-4",
        resumen: "Eliminó al integrante con código TC01 del cuerpo académico «CA-01».",
      }),
    });
    const resumen = dobles.auditoria.create.mock.calls[0][0].data.resumen as string;
    expect(resumen).not.toContain("Ana");
    expect(resumen).not.toContain("López");
  });

  it("si la baja del integrante se rechaza no deja registro", async () => {
    dobles.integranteCa.findMany.mockResolvedValue([]);

    const resultado = await quitarIntegrante({}, formulario({ cuerpoId: "3", id: "4" }));

    expect(resultado.error).toBeTruthy();
    expect(dobles.$transaction).not.toHaveBeenCalled();
    expect(dobles.auditoria.create).not.toHaveBeenCalled();
  });

  it("al eliminar una LGAC guarda su id y la clave del cuerpo, sin el nombre de la línea", async () => {
    dobles.lgac.findFirst.mockResolvedValue({ nombre: "Materiales", cuerpo: { clave: "CA-01" } });
    dobles.lgac.deleteMany.mockResolvedValue({ count: 1 });

    await eliminarLgac({}, formulario({ id: "12", cuerpoId: "3" }));

    expect(dobles.auditoria.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        modulo: "cuerpos-academicos",
        accion: "registro.eliminado",
        entidad: "Lgac",
        entidadId: "12",
        resumen: "Eliminó la LGAC 12 del cuerpo académico «CA-01».",
      }),
    });
    expect(dobles.auditoria.create.mock.calls[0][0].data.resumen).not.toContain("Materiales");
  });

  it("si la LGAC ya no existe no deja registro", async () => {
    dobles.lgac.findFirst.mockResolvedValue(null);

    const resultado = await eliminarLgac({}, formulario({ id: "12", cuerpoId: "3" }));

    expect(resultado.error).toBeTruthy();
    expect(dobles.$transaction).not.toHaveBeenCalled();
    expect(dobles.auditoria.create).not.toHaveBeenCalled();
  });

  it("si no se puede escribir la bitácora, el error sube y no se confirma el borrado", async () => {
    dobles.cuerpoAcademico.findUnique.mockResolvedValue({
      clave: "CA-01",
      nombre: "Cuerpo",
      _count: { integrantes: 0, lgacs: 0 },
    });
    dobles.cuerpoAcademico.deleteMany.mockResolvedValue({ count: 1 });
    dobles.auditoria.create.mockRejectedValue(new Error("falla de la base"));

    await expect(eliminarCuerpo({}, formulario({ id: "7" }))).rejects.toThrow("falla de la base");
    expect(dobles.redirect).not.toHaveBeenCalled();
  });
});
