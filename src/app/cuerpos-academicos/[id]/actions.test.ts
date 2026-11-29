import { Prisma } from "@/generated/prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { asignarIntegrante, cambiarIntegrante, guardarLider, quitarIntegrante, registrarLgac } from "./actions";

const dobles = vi.hoisted(() => {
  const prisma = {
    requireModulo: vi.fn(),
    revalidatePath: vi.fn(),
    redirect: vi.fn(),
    cuerpoAcademico: { findUnique: vi.fn(), updateMany: vi.fn() },
    profesor: { findUnique: vi.fn() },
    integranteCa: { findMany: vi.fn(), create: vi.fn(), deleteMany: vi.fn() },
    auditoria: { create: vi.fn() },
    historialCa: { createMany: vi.fn() },
    lgac: { findMany: vi.fn(), create: vi.fn() },
    $transaction: vi.fn(),
  };
  prisma.$transaction.mockImplementation(async (fn: (tx: typeof prisma) => unknown) => fn(prisma));
  return prisma;
});
vi.mock("@/lib/auth/session", () => ({ requireModulo: dobles.requireModulo }));
vi.mock("@/lib/prisma", () => ({ prisma: dobles }));
vi.mock("next/cache", () => ({ revalidatePath: dobles.revalidatePath }));
vi.mock("next/navigation", () => ({ redirect: dobles.redirect, RedirectType: { replace: "replace" } }));

const prodep = { resultado: "APROBADO", inicio: new Date("2020-01-01T00:00:00.000Z"), fin: new Date("2030-12-31T00:00:00.000Z") };

const profesor = {
  id: 4,
  nombres: "Ana",
  apellidos: "López",
  codigo: "TC01",
  tipoContratacion: "TIEMPO_COMPLETO",
  estatusLaboral: "ACTIVO",
  reconocimientosProdep: [prodep],
};

function errorPrisma(code: string) {
  return new Prisma.PrismaClientKnownRequestError("falla simulada", { code, clientVersion: "prueba" });
}

function formularioIntegrante(extra: Record<string, string> = {}) {
  const datos = new FormData();
  for (const [clave, valor] of Object.entries({ cuerpoId: "3", profesorId: "4", ...extra })) datos.set(clave, valor);
  return datos;
}

function formularioLgac(ids = ["4", "5"]) {
  const datos = new FormData();
  datos.set("cuerpoId", "3");
  datos.set("nombre", "Materiales");
  datos.set("descripcion", "Línea de materiales");
  for (const id of ids) datos.append("profesorIds", id);
  return datos;
}

describe("alta de integrante y LGAC en modal (RF-013, RF-015, D-214, #186)", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    dobles.requireModulo.mockResolvedValue({ id: "11111111-1111-4111-8111-111111111111", correo: "coord@ejemplo.edu", rol: "ADMINISTRADOR" });
    dobles.$transaction.mockImplementation(async (fn: (tx: typeof dobles) => unknown) => fn(dobles));
    dobles.cuerpoAcademico.findUnique.mockResolvedValue({ id: 3 });
    dobles.profesor.findUnique.mockResolvedValue(profesor);
    dobles.integranteCa.findMany.mockResolvedValue([]);
    dobles.integranteCa.create.mockResolvedValue({ cuerpoId: 3, profesorId: 4 });
    dobles.lgac.findMany.mockResolvedValue([]);
    dobles.lgac.create.mockResolvedValue({ id: 12 });
  });

  it("exige el permiso del módulo antes de leer o escribir datos", async () => {
    dobles.requireModulo.mockRejectedValue(new Error("sin permiso"));
    await expect(asignarIntegrante({}, formularioIntegrante())).rejects.toThrow("sin permiso");
    await expect(registrarLgac({}, formularioLgac())).rejects.toThrow("sin permiso");
    expect(dobles.requireModulo).toHaveBeenCalledWith("cuerpos-academicos");
    expect(dobles.integranteCa.create).not.toHaveBeenCalled();
    expect(dobles.lgac.create).not.toHaveBeenCalled();
  });

  it("asignar un integrante devuelve un éxito confirmado, sin redirigir", async () => {
    const resultado = await asignarIntegrante({}, formularioIntegrante());
    expect(resultado).toEqual({ exito: "Se asignó a López Ana (TC01) como integrante." });
    expect(dobles.$transaction).toHaveBeenCalled();
    expect(dobles.integranteCa.create).toHaveBeenCalledWith({ data: { cuerpoId: 3, profesorId: 4 } });
    expect(dobles.historialCa.createMany).toHaveBeenCalledWith({
      data: [expect.objectContaining({ cuerpoId: 3, tipo: "ALTA_INTEGRANTE", profesorId: 4, actorCorreo: "coord@ejemplo.edu" })],
    });
    expect(dobles.revalidatePath).toHaveBeenCalledWith("/cuerpos-academicos/3");
    expect(dobles.redirect).not.toHaveBeenCalled();
  });

  it("un integrante inválido devuelve el error en español con su campo y el valor, sin crear", async () => {
    const resultado = await asignarIntegrante({}, formularioIntegrante({ profesorId: "" }));
    expect(resultado.exito).toBeUndefined();
    expect(resultado.campo).toBe("profesorId");
    expect(resultado.error).toBeTruthy();
    expect(resultado.error).not.toMatch(/invalid|expected|received/i);
    expect(resultado.valores).toEqual({ profesorId: "", fechaEfectiva: "" });
    expect(dobles.integranteCa.create).not.toHaveBeenCalled();
    expect(dobles.redirect).not.toHaveBeenCalled();
  });

  it("si el profesor ya es integrante al guardar (P2002), no cierra y lo avisa", async () => {
    dobles.integranteCa.create.mockRejectedValue(errorPrisma("P2002"));
    const resultado = await asignarIntegrante({}, formularioIntegrante());
    expect(resultado.exito).toBeUndefined();
    expect(resultado.campo).toBe("profesorId");
    expect(resultado.error).toBe("Ese profesor ya es integrante de este cuerpo académico.");
    expect(resultado.valores).toEqual({ profesorId: "4", fechaEfectiva: "" });
    expect(dobles.revalidatePath).not.toHaveBeenCalled();
    expect(dobles.redirect).not.toHaveBeenCalled();
  });

  it("una fecha futura no crea al integrante", async () => {
    const resultado = await asignarIntegrante({}, formularioIntegrante({ fechaEfectiva: "2999-01-01" }));
    expect(resultado).toMatchObject({ campo: "fechaEfectiva", error: "La fecha del cambio no puede ser posterior a hoy." });
    expect(dobles.$transaction).not.toHaveBeenCalled();
  });

  it("si el historial falla, no confirma el alta", async () => {
    dobles.historialCa.createMany.mockRejectedValue(new Error("historial"));
    await expect(asignarIntegrante({}, formularioIntegrante())).rejects.toThrow("historial");
    expect(dobles.$transaction).toHaveBeenCalled();
    expect(dobles.revalidatePath).not.toHaveBeenCalled();
  });

  it("una LGAC con varios integrantes devuelve éxito y los vincula todos, sin redirigir", async () => {
    dobles.integranteCa.findMany.mockResolvedValue([
      { profesorId: 4, profesor: { ...profesor, reconocimientosProdep: [] } },
      { profesorId: 5, profesor: { ...profesor, id: 5, codigo: "TC02", reconocimientosProdep: [] } },
    ]);
    const resultado = await registrarLgac({}, formularioLgac(["4", "5", "5"]));
    expect(resultado).toEqual({ exito: "Se registró la LGAC «Materiales» correctamente." });
    expect(dobles.lgac.create).toHaveBeenCalledWith({
      data: {
        cuerpoId: 3,
        nombre: "Materiales",
        descripcion: "Línea de materiales",
        profesores: { connect: [{ id: 4 }, { id: 5 }] },
      },
    });
    expect(dobles.redirect).not.toHaveBeenCalled();
  });

  it("una LGAC sin integrantes marcados devuelve el error con el campo y conserva el nombre", async () => {
    const resultado = await registrarLgac({}, formularioLgac([]));
    expect(resultado.exito).toBeUndefined();
    expect(resultado.campo).toBe("profesorIds");
    expect(resultado.error).toBe("Elige al menos un integrante de esta línea.");
    expect(resultado.valores).toEqual(expect.objectContaining({ nombre: "Materiales", profesorIds: [] }));
    expect(dobles.lgac.create).not.toHaveBeenCalled();
  });

  it("una LGAC con el mismo nombre se rechaza con el campo marcado y conserva los integrantes", async () => {
    dobles.integranteCa.findMany.mockResolvedValue([
      { profesorId: 4, profesor: { ...profesor, reconocimientosProdep: [] } },
    ]);
    dobles.lgac.findMany.mockResolvedValue([{ id: 8, nombre: "Materiales" }]);
    const resultado = await registrarLgac({}, formularioLgac(["4"]));
    expect(resultado.exito).toBeUndefined();
    expect(resultado.campo).toBe("nombre");
    expect(resultado.error).toBe("Ya existe la LGAC «Materiales» en este cuerpo académico.");
    expect(resultado.valores).toEqual(expect.objectContaining({ profesorIds: ["4"] }));
    expect(dobles.lgac.create).not.toHaveBeenCalled();
  });
});

// Revisión del #490: el historial también se escribe al quitar, editar y designar líder, con la fecha de México.
describe("historial de altas, bajas y líder en las demás acciones (D-310, revisión del #490)", () => {
  const otro = { ...profesor, id: 6, nombres: "Luis", apellidos: "Pérez", codigo: "TC06" };
  const integrante = (p: typeof profesor) => ({ profesorId: p.id, profesor: { ...p, reconocimientosProdep: [] } });
  const entradas = () => dobles.historialCa.createMany.mock.calls.at(-1)?.[0].data.map(
    (e: { tipo: string; profesorId: number | null; liderAnteriorId: number | null }) => [e.tipo, e.profesorId, e.liderAnteriorId],
  );
  const formulario = (campos: Record<string, string>) => {
    const datos = new FormData();
    for (const [clave, valor] of Object.entries({ cuerpoId: "3", ...campos })) datos.set(clave, valor);
    return datos;
  };

  beforeEach(() => {
    vi.resetAllMocks();
    dobles.requireModulo.mockResolvedValue({ id: "11111111-1111-4111-8111-111111111111", correo: "coord@ejemplo.edu", rol: "ADMINISTRADOR" });
    dobles.$transaction.mockImplementation(async (fn: (tx: typeof dobles) => unknown) => fn(dobles));
    dobles.integranteCa.findMany.mockResolvedValue([integrante(profesor), integrante(otro)]);
    dobles.cuerpoAcademico.findUnique.mockResolvedValue({ id: 3, clave: "CA-01", liderId: 4 });
    dobles.cuerpoAcademico.updateMany.mockResolvedValue({ count: 1 });
    dobles.integranteCa.deleteMany.mockResolvedValue({ count: 1 });
    dobles.integranteCa.create.mockResolvedValue({});
    dobles.profesor.findUnique.mockImplementation(async ({ where }: { where: { id: number } }) => ({ ...profesor, id: where.id, codigo: "TC0" + where.id }));
    dobles.lgac.findMany.mockResolvedValue([]);
    dobles.historialCa.createMany.mockResolvedValue({ count: 1 });
    dobles.auditoria.create.mockResolvedValue({});
  });

  it("quitar al líder anota la baja y que el cuerpo se quedó sin líder", async () => {
    await quitarIntegrante({}, formulario({ id: "4" }));
    expect(entradas()).toEqual([["BAJA_INTEGRANTE", 4, null], ["CAMBIO_LIDER", null, 4]]);
  });

  it("quitar a quien no es líder anota solo la baja", async () => {
    await quitarIntegrante({}, formulario({ id: "6" }));
    expect(entradas()).toEqual([["BAJA_INTEGRANTE", 6, null]]);
  });

  it("quitar con una fecha futura no abre la transacción y marca el campo de fecha", async () => {
    const resultado = await quitarIntegrante({}, formulario({ id: "4", fechaEfectiva: "2999-01-01" }));
    expect(resultado).toMatchObject({ campo: "fechaEfectiva", error: "La fecha del cambio no puede ser posterior a hoy." });
    expect(dobles.$transaction).not.toHaveBeenCalled();
  });

  it("si el historial falla al quitar, el error sube y no se confirma", async () => {
    dobles.historialCa.createMany.mockRejectedValue(new Error("historial"));
    await expect(quitarIntegrante({}, formulario({ id: "4" }))).rejects.toThrow("historial");
    expect(dobles.redirect).not.toHaveBeenCalled();
    expect(dobles.revalidatePath).not.toHaveBeenCalled();
  });

  it("editar al líder anota baja, alta y que el cuerpo se quedó sin líder", async () => {
    await cambiarIntegrante({}, formulario({ id: "4", profesorId: "5" }));
    expect(entradas()).toEqual([["BAJA_INTEGRANTE", 4, null], ["ALTA_INTEGRANTE", 5, null], ["CAMBIO_LIDER", null, 4]]);
  });

  it("editar sin cambiar de persona no anota nada", async () => {
    await cambiarIntegrante({}, formulario({ id: "4", profesorId: "4" }));
    expect(dobles.historialCa.createMany).not.toHaveBeenCalled();
  });

  it("editar con una fecha futura marca el campo y no escribe", async () => {
    const resultado = await cambiarIntegrante({}, formulario({ id: "4", profesorId: "5", fechaEfectiva: "2999-01-01" }));
    expect(resultado).toMatchObject({ campo: "fechaEfectiva" });
    expect(dobles.$transaction).not.toHaveBeenCalled();
  });

  it("designar a otro líder anota el cambio con el líder anterior; designar al mismo no anota nada", async () => {
    await guardarLider({}, formulario({ profesorId: "6" }));
    expect(entradas()).toEqual([["CAMBIO_LIDER", 6, 4]]);
    dobles.historialCa.createMany.mockClear();
    const igual = await guardarLider({}, formulario({ profesorId: "4" }));
    expect(igual.designado).toBeTruthy();
    expect(dobles.historialCa.createMany).not.toHaveBeenCalled();
  });

  it("designar con una fecha futura marca el campo y no escribe", async () => {
    const resultado = await guardarLider({}, formulario({ profesorId: "6", fechaEfectiva: "2999-01-01" }));
    expect(resultado).toMatchObject({ campo: "fechaEfectiva" });
    expect(dobles.historialCa.createMany).not.toHaveBeenCalled();
  });

  it("sin fecha, de noche en México, anota el día de México y no el día UTC siguiente", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-30T02:00:00.000Z")); // 20:00 del 29 de noviembre en México
    try {
      await quitarIntegrante({}, formulario({ id: "6" }));
      expect(dobles.historialCa.createMany.mock.calls[0][0].data[0].fechaEfectiva).toEqual(new Date("2026-11-29T00:00:00.000Z"));
    } finally {
      vi.useRealTimers();
    }
  });
});
