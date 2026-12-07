"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { siiauActivo } from "@/lib/auth/siiau";
import { entrarConSiiau } from "@/lib/auth/siiau-sesion";
import { prisma } from "@/lib/prisma";
import { createClient } from "@/lib/supabase/server";
import { DURACION_COOKIE_TEMA, temaGuardado } from "@/modules/cuenta/tema";

const credenciales = z.object({
  correo: z.email(),
  contrasena: z.string().min(1),
});

const credencialesUdg = z.object({
  codigo: z.string().regex(/^[A-Za-z0-9]{1,20}$/),
  contrasena: z.string().min(1).max(200),
});

// `correo` vuelve al formulario: React 19 lo reinicia al terminar la acción.
export type EstadoLogin = { error?: string; correo?: string };

export async function iniciarSesion(_: EstadoLogin, formData: FormData): Promise<EstadoLogin> {
  const correo = String(formData.get("correo") ?? "");
  // Sin arroba es un código UDG, solo si SIIAU está encendido.
  if (siiauActivo() && !correo.includes("@")) return iniciarConCodigo(correo, formData);

  const datos = credenciales.safeParse({ correo, contrasena: formData.get("contrasena") });
  if (!datos.success) return { error: "Escribe un correo válido y tu contraseña.", correo };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: datos.data.correo,
    password: datos.data.contrasena,
  });
  if (error) return { error: "El correo o la contraseña no coinciden.", correo };

  // Con la contraseña correcta ya se puede decir, sin filtrar nada a quien no la conoce, que el acceso
  // fue desactivado desde el panel (#349). Sin perfil o con la base caída sigue el flujo de siempre:
  // getPerfil() vuelve a negar el acceso en cada página.
  const perfil = await leerPerfilDeAcceso(data.user.id);
  if (perfil && !perfil.activo) {
    await supabase.auth.signOut();
    return { error: "Tu acceso está desactivado. Pide a la Coordinación que lo reactive.", correo };
  }

  await aplicarTemaGuardado(perfil?.tema);
  redirect("/");
}

async function iniciarConCodigo(correo: string, formData: FormData): Promise<EstadoLogin> {
  const datos = credencialesUdg.safeParse({ codigo: correo.trim(), contrasena: formData.get("contrasena") });
  if (!datos.success) return { error: "Escribe tu correo o tu código UDG, y tu contraseña.", correo };

  const resultado = await entrarConSiiau(datos.data.codigo, datos.data.contrasena);
  if ("error" in resultado) return { error: resultado.error, correo };

  await aplicarTemaGuardado(resultado.tema);
  redirect("/");
}

async function leerPerfilDeAcceso(perfilId: string) {
  try {
    return await prisma.perfil.findUnique({ where: { id: perfilId }, select: { tema: true, activo: true } });
  } catch {
    return null; // El tema es secundario y getPerfil() decide el acceso: un fallo aquí no impide iniciar sesión.
  }
}

// Si la persona ya eligió un tema (#283), se escribe en la cookie que lee src/app/layout.tsx para
// que la siga a este navegador. Sin tema guardado o con un fallo, queda el del navegador.
async function aplicarTemaGuardado(temaDelPerfil: string | null | undefined) {
  try {
    const tema = temaGuardado(temaDelPerfil);
    if (!tema) return;
    (await cookies()).set("tema", tema, {
      path: "/",
      maxAge: DURACION_COOKIE_TEMA,
      sameSite: "lax",
      httpOnly: false, // el script de layout.tsx la lee con document.cookie
    });
  } catch {
    // El tema es secundario: nunca debe impedir iniciar sesión.
  }
}

export async function cerrarSesion() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
