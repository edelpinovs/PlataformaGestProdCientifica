import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { entrarConSiiau } from "./siiau-sesion";

const dobles = vi.hoisted(() => ({
  profesor: vi.fn(),
  perfilPorCorreo: vi.fn(),
  crearPerfil: vi.fn(),
  ligarPerfil: vi.fn(),
  borrarInvitacion: vi.fn(),
  createUser: vi.fn(),
  generateLink: vi.fn(),
  verifyOtp: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    profesor: { findUnique: dobles.profesor },
    perfil: { findUnique: dobles.perfilPorCorreo, create: dobles.crearPerfil, update: dobles.ligarPerfil },
    invitacionPendiente: { deleteMany: dobles.borrarInvitacion },
  },
}));
vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({ auth: { admin: { createUser: dobles.createUser, generateLink: dobles.generateLink } } }),
}));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ auth: { verifyOtp: dobles.verifyOtp } }) }));

const profesor = { id: 7, correo: "ana.demo@demo.invalid", perfil: null, invitacion: null };
const perfil = { id: "u1", correo: "ana.demo@demo.invalid", rol: "DOCENTE", profesorId: 7, activo: true, tema: "oscuro" };

function siiauResponde(cuerpo: unknown) {
  const peticion = vi.fn().mockResolvedValue({ json: async () => cuerpo });
  vi.stubGlobal("fetch", peticion);
  return peticion;
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("SIIAU_VALIDATE_URL", "http://siiau.invalid/validar");
  vi.stubEnv("SUPABASE_SECRET_KEY", "llave-ficticia");
  dobles.profesor.mockResolvedValue(profesor);
  dobles.perfilPorCorreo.mockResolvedValue(null);
  dobles.createUser.mockResolvedValue({ error: null });
  dobles.generateLink.mockResolvedValue({ data: { user: { id: "u1" }, properties: { hashed_token: "h" } }, error: null });
  dobles.verifyOtp.mockResolvedValue({ error: null });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("entrarConSiiau", () => {
  it("la primera vez crea la cuenta de docente sin contraseña y abre la sesión", async () => {
    const peticion = siiauResponde({ nombre: "Ana Demo" });
    expect(await entrarConSiiau("1234567", "ClaveDemo1")).toEqual({ tema: null });
    expect(String(peticion.mock.calls[0][1].body)).toBe("codigo=1234567&pass=ClaveDemo1");
    expect(dobles.createUser).toHaveBeenCalledWith({ email: profesor.correo, email_confirm: true });
    expect(dobles.crearPerfil).toHaveBeenCalledWith({ data: { id: "u1", correo: profesor.correo, rol: "DOCENTE", profesorId: 7 } });
    expect(dobles.verifyOtp).toHaveBeenCalledWith({ type: "email", token_hash: "h" });
  });

  it("con cuenta existente no crea nada y conserva el tema", async () => {
    siiauResponde({ nombre: "Ana Demo" });
    dobles.profesor.mockResolvedValue({ ...profesor, perfil });
    expect(await entrarConSiiau("1234567", "x")).toEqual({ tema: "oscuro" });
    expect(dobles.createUser).not.toHaveBeenCalled();
    expect(dobles.crearPerfil).not.toHaveBeenCalled();
  });

  it.each([
    [{ ...perfil, rol: "ADMINISTRADOR" }, "Esta cuenta entra con su correo y su contraseña de la plataforma."],
    [{ ...perfil, profesorId: 99 }, "Esta cuenta entra con su correo y su contraseña de la plataforma."],
    [{ ...perfil, activo: false }, "Tu acceso está desactivado. Pide a la Coordinación que lo reactive."],
  ])("no abre sesión con un perfil que no corresponde (%#)", async (otro, error) => {
    siiauResponde({ nombre: "Ana Demo" });
    dobles.perfilPorCorreo.mockResolvedValue(otro);
    expect(await entrarConSiiau("1234567", "x")).toEqual({ error });
    expect(dobles.generateLink).not.toHaveBeenCalled();
  });

  it("no crea cuenta a quien tiene pendiente una invitación con otro rol", async () => {
    siiauResponde({ nombre: "Ana Demo" });
    dobles.profesor.mockResolvedValue({ ...profesor, invitacion: { rol: "COORDINADOR" } });
    expect(await entrarConSiiau("1234567", "x")).toHaveProperty("error");
    expect(dobles.createUser).not.toHaveBeenCalled();
  });

  it("con contraseña rechazada no consulta la base", async () => {
    siiauResponde({ respuesta: false });
    expect(await entrarConSiiau("1234567", "x")).toEqual({ error: "El código UDG o la contraseña no coinciden." });
    expect(dobles.profesor).not.toHaveBeenCalled();
  });

  it("sin red avisa y no abre sesión: no hay copia local", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("ECONNREFUSED")));
    expect(await entrarConSiiau("1234567", "x")).toEqual({
      error: "SIIAU no responde. Entra con tu correo y tu contraseña de la plataforma.",
    });
    expect(dobles.profesor).not.toHaveBeenCalled();
  });

  it("un código que no está en Profesores no crea cuenta", async () => {
    siiauResponde({ nombre: "Ana Demo" });
    dobles.profesor.mockResolvedValue(null);
    expect(await entrarConSiiau("1234567", "x")).toHaveProperty("error");
    expect(dobles.createUser).not.toHaveBeenCalled();
  });

  it("un fallo de la base se contesta en español", async () => {
    siiauResponde({ nombre: "Ana Demo" });
    dobles.profesor.mockRejectedValue(new Error("Can't reach database server"));
    expect(await entrarConSiiau("1234567", "x")).toEqual({
      error: "No se pudo abrir tu sesión. Entra con tu correo o inténtalo más tarde.",
    });
  });
});
