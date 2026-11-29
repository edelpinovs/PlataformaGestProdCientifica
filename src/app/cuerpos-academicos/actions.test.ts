import { Prisma } from "@/generated/prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { registrarCuerpo } from "./actions";

const dobles = vi.hoisted(() => ({
  requireModulo: vi.fn(),
  revalidatePath: vi.fn(),
  redirect: vi.fn(),
  departamento: { findMany: vi.fn() },
  cuerpoAcademico: { findMany: vi.fn(), create: vi.fn() },
}));
vi.mock("@/lib/auth/session", () => ({ requireModulo: dobles.requireModulo }));
vi.mock("@/lib/prisma", () => ({ prisma: dobles }));
vi.mock("next/cache", () => ({ revalidatePath: dobles.revalidatePath }));
vi.mock("next/navigation", () => ({ redirect: dobles.redirect, RedirectType: { replace: "replace" } }));

function formulario(extra: Record<string, string> = {}) {
  const datos = new FormData();
  const base: Record<string, string> = {
    clave: "CA-001",
    nombre: "Cuerpo de computación",
    nivel: "EN_FORMACION",
    areaProdep: "Ingeniería y tecnología",
    disciplina: "Ciencias de la computación",
    departamentoId: "1",
    anioRegistro: "2024",
    anioVencimiento: "2027",
    ...extra,
  };
  for (const [clave, valor] of Object.entries(base)) datos.set(clave, valor);
  return datos;
}

function errorPrisma(code: string) {
  return new Prisma.PrismaClientKnownRequestError("falla simulada", { code, clientVersion: "prueba" });
}

describe("alta de cuerpo académico en modal (RF-012, D-214, #186)", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    dobles.requireModulo.mockResolvedValue({ rol: "ADMINISTRADOR" });
    dobles.departamento.findMany.mockResolvedValue([{ id: 1, nombre: "Ciencias" }]);
    dobles.cuerpoAcademico.findMany.mockResolvedValue([]);
    dobles.cuerpoAcademico.create.mockResolvedValue({ id: 1 });
  });

  it("exige el permiso del módulo antes de leer o escribir datos", async () => {
    dobles.requireModulo.mockRejectedValue(new Error("sin permiso"));
    await expect(registrarCuerpo({}, formulario())).rejects.toThrow("sin permiso");
    expect(dobles.requireModulo).toHaveBeenCalledWith("cuerpos-academicos");
    expect(dobles.departamento.findMany).not.toHaveBeenCalled();
    expect(dobles.cuerpoAcademico.create).not.toHaveBeenCalled();
  });

  it("un alta correcta devuelve un éxito confirmado, sin redirigir, y actualiza el listado", async () => {
    const resultado = await registrarCuerpo({}, formulario({ clave: "ca-001" }));
    expect(resultado).toEqual({ exito: "Se registró «Cuerpo de computación» correctamente." });
    expect(dobles.cuerpoAcademico.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ clave: "CA-001", departamentoId: 1, anioRegistro: 2024, anioVencimiento: 2027 }),
    });
    expect(dobles.revalidatePath).toHaveBeenCalledWith("/cuerpos-academicos");
    expect(dobles.redirect).not.toHaveBeenCalled();
  });

  it("un dato inválido devuelve el error en español con su campo y los valores, sin crear", async () => {
    const resultado = await registrarCuerpo({}, formulario({ clave: "1" }));
    expect(resultado.exito).toBeUndefined();
    expect(resultado.campo).toBe("clave");
    expect(resultado.error).toMatch(/clave/i);
    expect(resultado.error).not.toMatch(/invalid|expected|received/i);
    expect(resultado.valores).toEqual(expect.objectContaining({ clave: "1", nombre: "Cuerpo de computación" }));
    expect(dobles.cuerpoAcademico.create).not.toHaveBeenCalled();
    expect(dobles.redirect).not.toHaveBeenCalled();
  });

  it("una clave ya registrada se rechaza con el campo marcado y conserva los valores", async () => {
    dobles.cuerpoAcademico.findMany.mockResolvedValue([{ id: 9, clave: "CA-001" }]);
    const resultado = await registrarCuerpo({}, formulario());
    expect(resultado.exito).toBeUndefined();
    expect(resultado.campo).toBe("clave");
    expect(resultado.error).toBe("Ya existe un cuerpo académico con la clave «CA-001».");
    expect(resultado.valores).toEqual(expect.objectContaining({ clave: "CA-001" }));
    expect(dobles.cuerpoAcademico.create).not.toHaveBeenCalled();
  });

  it("si otro administrador lo registró entre la consulta y el alta (P2002), no cierra y lo avisa", async () => {
    dobles.cuerpoAcademico.create.mockRejectedValue(errorPrisma("P2002"));
    const resultado = await registrarCuerpo({}, formulario());
    expect(resultado.exito).toBeUndefined();
    expect(resultado.campo).toBe("clave");
    expect(resultado.error).toBe("Esa clave ya existe en el catálogo de cuerpos académicos.");
    expect(resultado.valores).toEqual(expect.objectContaining({ clave: "CA-001" }));
    expect(dobles.revalidatePath).not.toHaveBeenCalled();
    expect(dobles.redirect).not.toHaveBeenCalled();
  });
});
