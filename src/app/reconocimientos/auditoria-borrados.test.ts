import { beforeEach, describe, expect, it, vi } from "vitest";
import { eliminarReconocimientoProdep } from "./prodep/actions";
import { eliminarReconocimientoSnii } from "./snii/actions";

// #378: cada borrado de un reconocimiento SNII o PRODEP deja su constancia en la bitácora, dentro de la
// misma transacción. Datos ficticios.

const dobles = vi.hoisted(() => {
  const modelo = () => ({ findUnique: vi.fn(), deleteMany: vi.fn() });
  const tx = { reconocimientoSnii: modelo(), reconocimientoProdep: modelo(), auditoria: { create: vi.fn() } };
  return {
    requireModulo: vi.fn(),
    redirect: vi.fn(),
    tx,
    reconocimientoSnii: modelo(),
    reconocimientoProdep: modelo(),
    $transaction: vi.fn(),
  };
});
vi.mock("@/lib/auth/session", () => ({ requireModulo: dobles.requireModulo }));
vi.mock("@/lib/prisma", () => ({ prisma: dobles }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: dobles.redirect, RedirectType: { replace: "replace" } }));

const actor = { id: "perfil-ficticio-1", correo: "admin@ejemplo.test", rol: "ADMINISTRADOR" };

function formulario(id: string) {
  const datos = new FormData();
  datos.set("id", id);
  return datos;
}

const casos = [
  {
    tipo: "SNII",
    modelo: "reconocimientoSnii",
    entidad: "ReconocimientoSnii",
    eliminar: eliminarReconocimientoSnii,
    destino: "/reconocimientos/snii?eliminado=1",
  },
  {
    tipo: "PRODEP",
    modelo: "reconocimientoProdep",
    entidad: "ReconocimientoProdep",
    eliminar: eliminarReconocimientoProdep,
    destino: "/reconocimientos/prodep?eliminado=1",
  },
] as const;

describe.each(casos)("#378: bitácora al eliminar un reconocimiento $tipo", ({ tipo, modelo, entidad, eliminar, destino }) => {
  beforeEach(() => {
    vi.resetAllMocks();
    dobles.requireModulo.mockResolvedValue(actor);
    dobles[modelo].findUnique.mockResolvedValue({ convocatoriaId: null, profesor: { codigo: "P-0001" } });
    dobles.tx[modelo].deleteMany.mockResolvedValue({ count: 1 });
    dobles.tx.auditoria.create.mockResolvedValue({});
    dobles.$transaction.mockImplementation((fn: (tx: typeof dobles.tx) => unknown) => fn(dobles.tx));
  });

  it("borra y escribe el evento esperado en la misma transacción", async () => {
    await eliminar({}, formulario("12"));

    expect(dobles.$transaction).toHaveBeenCalledOnce();
    expect(dobles.tx[modelo].deleteMany).toHaveBeenCalledWith({ where: { id: 12, convocatoriaId: null } });
    expect(dobles.tx.auditoria.create).toHaveBeenCalledWith({
      data: {
        actorId: actor.id,
        actorCorreo: actor.correo,
        modulo: "reconocimientos",
        accion: "registro.eliminado",
        entidad,
        entidadId: "12",
        resumen: `Eliminó el reconocimiento ${tipo} 12 del profesor con código P-0001.`,
      },
    });
    expect(dobles.redirect).toHaveBeenCalledWith(destino, "replace");
  });

  it("no escribe el evento si el reconocimiento ya no existe", async () => {
    dobles[modelo].findUnique.mockResolvedValue(null);

    const estado = await eliminar({}, formulario("12"));

    expect(estado).toEqual({ error: "Ese reconocimiento ya no existe. Recarga la página." });
    expect(dobles.$transaction).not.toHaveBeenCalled();
    expect(dobles.tx.auditoria.create).not.toHaveBeenCalled();
  });

  it("no escribe el evento si el reconocimiento viene de una convocatoria", async () => {
    dobles[modelo].findUnique.mockResolvedValue({ convocatoriaId: 3, profesor: { codigo: "P-0001" } });

    const estado = await eliminar({}, formulario("12"));

    expect(estado).toEqual({
      error: "No se puede eliminar: este reconocimiento forma parte de un resultado oficial de convocatoria.",
    });
    expect(dobles.$transaction).not.toHaveBeenCalled();
    expect(dobles.tx.auditoria.create).not.toHaveBeenCalled();
  });

  it("no escribe el evento si otra persona lo borró antes del borrado", async () => {
    dobles.tx[modelo].deleteMany.mockResolvedValue({ count: 0 });
    dobles[modelo].findUnique
      .mockResolvedValueOnce({ convocatoriaId: null, profesor: { codigo: "P-0001" } })
      .mockResolvedValueOnce(null);

    const estado = await eliminar({}, formulario("12"));

    expect(estado).toEqual({ error: "Ese reconocimiento ya no existe. Recarga la página." });
    expect(dobles.tx.auditoria.create).not.toHaveBeenCalled();
    expect(dobles.redirect).not.toHaveBeenCalled();
  });

  it("si la constancia falla, el error deshace la transacción y no confirma el borrado", async () => {
    dobles.tx.auditoria.create.mockRejectedValue(new Error("falla de la bitácora"));

    await expect(eliminar({}, formulario("12"))).rejects.toThrow("falla de la bitácora");
    expect(dobles.redirect).not.toHaveBeenCalled();
  });

  it("no hace nada sin permiso del módulo", async () => {
    dobles.requireModulo.mockRejectedValue(new Error("Sin permiso"));

    await expect(eliminar({}, formulario("12"))).rejects.toThrow("Sin permiso");
    expect(dobles[modelo].findUnique).not.toHaveBeenCalled();
    expect(dobles.$transaction).not.toHaveBeenCalled();
  });
});
