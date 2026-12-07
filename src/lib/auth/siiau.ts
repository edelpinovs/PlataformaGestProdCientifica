// Login con código UDG validado por SIIAU, sin copia local de la contraseña (D-313).
// Apagado por omisión; cómo encenderlo está en docs/diseno/LOGIN_SIIAU.md.

export type EstadoValidacion = "aceptada" | "rechazada" | "inesperada";

// siiau-validate: `respuesta: false` son credenciales malas. Con `nombre`, el acceso es válido.
export function clasificarValidacion(data: unknown): EstadoValidacion {
  if (!data || typeof data !== "object") return "inesperada";
  const cuerpo = data as { respuesta?: unknown; nombre?: unknown };
  if (cuerpo.respuesta === false) return "rechazada";
  if (typeof cuerpo.nombre === "string" && cuerpo.nombre.length > 0) return "aceptada";
  return "inesperada";
}

// Apagado salvo que el servidor tenga la dirección de SIIAU y la llave para abrir la sesión (D-313).
export function siiauActivo(entorno: Record<string, string | undefined> = process.env): boolean {
  return Boolean(entorno.SIIAU_VALIDATE_URL && entorno.SUPABASE_SECRET_KEY);
}

// La contraseña solo viaja a SIIAU: no se guarda ni se escribe en los registros.
export async function validarEnSiiau(codigo: string, contrasena: string): Promise<EstadoValidacion | "sin-conexion"> {
  let respuesta: Response;
  try {
    respuesta = await fetch(process.env.SIIAU_VALIDATE_URL!, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ codigo, pass: contrasena }),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(5000),
    });
  } catch {
    return "sin-conexion";
  }
  try {
    return clasificarValidacion(await respuesta.json());
  } catch {
    return "inesperada";
  }
}
