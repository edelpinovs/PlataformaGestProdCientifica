import { createClient as crearClienteAdmin } from "@supabase/supabase-js";
import { prisma } from "@/lib/prisma";
import { createClient } from "@/lib/supabase/server";
import { validarEnSiiau } from "./siiau";

export type ResultadoSiiau = { tema: string | null } | { error: string };

const SOLO_CORREO = "Esta cuenta entra con su correo y su contraseña de la plataforma.";
const SIN_SESION = "No se pudo abrir tu sesión. Entra con tu correo o inténtalo más tarde.";

const MENSAJES = {
  rechazada: "El código UDG o la contraseña no coinciden.",
  "sin-conexion": "SIIAU no responde. Entra con tu correo y tu contraseña de la plataforma.",
  inesperada: "SIIAU no devolvió una respuesta válida. Entra con tu correo o inténtalo más tarde.",
};

// Valida contra SIIAU y abre la sesión de la persona sin conocer ni guardar su contraseña (D-313).
export async function entrarConSiiau(codigo: string, contrasena: string): Promise<ResultadoSiiau> {
  const validacion = await validarEnSiiau(codigo, contrasena);
  if (validacion !== "aceptada") return { error: MENSAJES[validacion] };

  try {
    return await abrirSesion(codigo);
  } catch {
    return { error: SIN_SESION };
  }
}

async function abrirSesion(codigo: string): Promise<ResultadoSiiau> {
  const profesor = await prisma.profesor.findUnique({
    where: { codigo },
    select: { id: true, correo: true, perfil: true, invitacion: { select: { rol: true } } },
  });
  if (!profesor) {
    return { error: "Tu código no está en el directorio de profesores. Pide a la Coordinación que te registre." };
  }

  const perfil = profesor.perfil ?? (await prisma.perfil.findUnique({ where: { correo: profesor.correo.toLowerCase() } }));
  // Solo Docente: quien edita profesores no debe poder llegar a una cuenta con más permisos
  // cambiando un código o un correo.
  const rol = perfil?.rol ?? profesor.invitacion?.rol ?? "DOCENTE";
  if (rol !== "DOCENTE" || (perfil?.profesorId != null && perfil.profesorId !== profesor.id)) {
    return { error: SOLO_CORREO };
  }
  if (perfil && !perfil.activo) return { error: "Tu acceso está desactivado. Pide a la Coordinación que lo reactive." };

  const correo = perfil?.correo ?? profesor.correo.toLowerCase();
  const admin = crearClienteAdmin(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  if (!perfil) {
    const { error } = await admin.auth.admin.createUser({ email: correo, email_confirm: true });
    if (error && error.code !== "email_exists") return { error: SIN_SESION };
  }
  const enlace = await admin.auth.admin.generateLink({ type: "magiclink", email: correo });
  const usuario = enlace.data.user;
  if (enlace.error || !usuario || (perfil && perfil.id !== usuario.id)) return { error: SIN_SESION };

  if (!perfil) {
    await prisma.perfil.create({ data: { id: usuario.id, correo, rol: "DOCENTE", profesorId: profesor.id } });
    await prisma.invitacionPendiente.deleteMany({ where: { profesorId: profesor.id } });
  } else if (perfil.profesorId == null) {
    await prisma.perfil.update({ where: { id: perfil.id }, data: { profesorId: profesor.id } });
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ type: "email", token_hash: enlace.data.properties.hashed_token });
  if (error) return { error: SIN_SESION };

  return { tema: perfil?.tema ?? null };
}
