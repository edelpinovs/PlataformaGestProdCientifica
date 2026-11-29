// Estado del sistema (issue 243): comprobaciones de solo lectura. Nunca devuelven valores de variables
// de entorno ni mensajes de error de las librerías: solo si algo responde y cuánto tardó.

export type ResultadoComprobacion = {
  responde: boolean;
  milisegundos: number;
  /** Verdadero si no contestó dentro del tiempo límite (distinto de un fallo que responde rápido). */
  agotado: boolean;
};

/** Segundos que se espera a un servicio antes de decir «no responde». */
export const LIMITE_COMPROBACION_MS = 3000;

export type Espera<T> = { ok: true; valor: T } | { ok: false; agotado: boolean };

/**
 * Ejecuta `tarea` y espera su valor como máximo `limiteMs`. Un fallo o pasar del límite devuelve
 * `ok: false` (con `agotado` si fue por tiempo), sin propagar el error ni esperar más. Sirve para toda
 * lectura de la página de sistema, no solo para el ping: si la base no contesta, ninguna consulta que
 * dependa de ella puede dejar la página colgada.
 */
export async function esperarConLimite<T>(
  tarea: () => Promise<T>,
  limiteMs: number = LIMITE_COMPROBACION_MS,
): Promise<Espera<T>> {
  let agotado = false;
  let temporizador: ReturnType<typeof setTimeout> | undefined;
  try {
    const limite = new Promise<never>((_, rechazar) => {
      temporizador = setTimeout(() => {
        agotado = true;
        rechazar(new Error("tiempo agotado"));
      }, limiteMs);
    });
    return { ok: true, valor: await Promise.race([Promise.resolve().then(tarea), limite]) };
  } catch {
    return { ok: false, agotado };
  } finally {
    clearTimeout(temporizador);
  }
}

/**
 * Ejecuta `ping` y mide cuánto tarda. Un fallo o pasar de `limiteMs` se convierte en «no responde», sin
 * propagar el error ni esperar más: una base que no contesta no debe dejar la página colgada.
 */
export async function comprobarServicio(
  ping: () => Promise<unknown>,
  ahora: () => number = () => performance.now(),
  limiteMs: number = LIMITE_COMPROBACION_MS,
): Promise<ResultadoComprobacion> {
  const inicio = ahora();
  const espera = await esperarConLimite(ping, limiteMs);
  return {
    responde: espera.ok,
    agotado: !espera.ok && espera.agotado,
    milisegundos: Math.max(0, Math.round(ahora() - inicio)),
  };
}

const ENTORNOS: Record<string, string> = { production: "Producción", preview: "Vista previa", development: "Desarrollo" };

/** Entorno de despliegue en español; fuera de Vercel es «Local». */
export function nombreEntorno(valor: string | undefined): string {
  return ENTORNOS[valor ?? ""] ?? "Local";
}

/** Los siete primeros caracteres del commit desplegado, o null si no hay. */
export function versionCorta(commit: string | undefined): string | null {
  const limpio = commit?.trim();
  return limpio ? limpio.slice(0, 7) : null;
}

// Fuentes externas (issue 279). Solo se comprueba que respondan, con una consulta pública, liviana y de
// solo lectura que no lleva claves ni datos de nadie. Scopus y Google Scholar no se consultan: cada
// consulta gasta su cuota, y Scopus ya tiene su propia fila («Clave de Scopus»).

/** Segundos que se espera a una fuente externa; es más amplio que el de la base porque va por internet. */
export const LIMITE_FUENTES_MS = 4000;

export type FuenteComprobable = { clave: string; nombre: string; url: string };

export const FUENTES_COMPROBABLES: readonly FuenteComprobable[] = [
  { clave: "CROSSREF", nombre: "Crossref", url: "https://api.crossref.org/types" },
  { clave: "OPENALEX", nombre: "OpenAlex", url: "https://api.openalex.org/works?per-page=1&select=id" },
  { clave: "ORCID", nombre: "ORCID", url: "https://pub.orcid.org/v3.0/search/?q=orcid:0000-0002-1825-0097&rows=0" },
];

export const FUENTES_SIN_COMPROBAR = "Scopus y Google Scholar no se consultan aquí para no gastar su cuota de consultas.";

export type ResultadoFuente = ResultadoComprobacion & {
  /** Código HTTP si la fuente contestó; ausente si no hubo respuesta. */
  codigo?: number;
};

type Peticion = (
  url: string,
  opciones: { signal: AbortSignal; headers: Record<string, string> },
) => Promise<{ status: number; body?: { cancel(): Promise<void> } | null }>;

/**
 * Pregunta a una fuente externa con un GET y mide cuánto tarda. Contesta «responde» solo con un código 2xx.
 * Cancela la petición al pasar `limiteMs`, y un fallo no propaga su mensaje, que podría llevar direcciones.
 */
export async function comprobarFuente(
  url: string,
  peticion: Peticion = fetch,
  ahora: () => number = () => performance.now(),
  limiteMs: number = LIMITE_FUENTES_MS,
): Promise<ResultadoFuente> {
  const inicio = ahora();
  const control = new AbortController();
  const temporizador = setTimeout(() => control.abort(), limiteMs);
  try {
    const respuesta = await peticion(url, { signal: control.signal, headers: { Accept: "application/json" } });
    // Solo importa el código: se descarta el cuerpo para no dejar la conexión abierta.
    void respuesta.body?.cancel().catch(() => undefined);
    return {
      responde: respuesta.status >= 200 && respuesta.status < 300,
      agotado: false,
      codigo: respuesta.status,
      milisegundos: Math.max(0, Math.round(ahora() - inicio)),
    };
  } catch {
    return { responde: false, agotado: control.signal.aborted, milisegundos: Math.max(0, Math.round(ahora() - inicio)) };
  } finally {
    clearTimeout(temporizador);
  }
}

/** Texto de la fila de una fuente o del almacenamiento, sin datos técnicos ni mensajes de librerías. */
export function detalleComprobacion(r: ResultadoFuente, limiteMs: number): string {
  if (r.responde) return `Respuesta en ${r.milisegundos} ms.`;
  if (r.agotado) return `No respondió en ${limiteMs / 1000} segundos.`;
  if (r.codigo !== undefined) return `Respondió con un error (código ${r.codigo}).`;
  return "No se pudo conectar.";
}
