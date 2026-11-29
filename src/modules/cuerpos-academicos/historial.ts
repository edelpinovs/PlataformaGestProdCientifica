// D-310: qué se anota en el historial de un cuerpo académico y con qué fecha.
// No toca la base. La pantalla y las acciones usan estas funciones.
import { fechaEscaneo, hoyMexico } from "@/modules/produccion/fechas-escaneo";

export const TIPOS_HISTORIAL_CA = ["ALTA_INTEGRANTE", "BAJA_INTEGRANTE", "CAMBIO_LIDER"] as const;
export type TipoHistorialCa = (typeof TIPOS_HISTORIAL_CA)[number];

export const ETIQUETA_TIPO_HISTORIAL: Record<TipoHistorialCa, string> = {
  ALTA_INTEGRANTE: "Alta de integrante",
  BAJA_INTEGRANTE: "Baja de integrante",
  CAMBIO_LIDER: "Cambio de líder",
};

const FECHA_INVALIDA = "Indica una fecha válida.";
const FECHA_FUTURA = "La fecha del cambio no puede ser posterior a hoy.";

export type EntradaHistorial = {
  tipo: TipoHistorialCa;
  profesorId: number | null;
  liderAnteriorId: number | null;
  fechaEfectiva: Date;
};

function diaUtc(fecha: Date) {
  return new Date(Date.UTC(fecha.getUTCFullYear(), fecha.getUTCMonth(), fecha.getUTCDate()));
}

/**
 * Hoy en Ciudad de México, como el día UTC a las 00:00 que usa `revisarFechaEfectiva`. No se usa el día UTC del
 * reloj: desde las 18:00 de México ya es el día siguiente, y el historial no se puede corregir (revisión del #490).
 */
export function hoyDeMexico(ahora: Date = new Date()): Date {
  return new Date(`${hoyMexico(ahora)}T00:00:00.000Z`);
}

/** «29/11/2026»: la fecha efectiva se guarda como día, sin hora ni zona. */
export function textoFechaEfectiva(fecha: Date): string {
  return new Intl.DateTimeFormat("es-MX", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" }).format(fecha);
}

/** «29/11/2026 20:41», en hora de Ciudad de México. */
export function textoRegistrado(registradoEn: Date): string {
  return fechaEscaneo(registradoEn);
}

/** Vacío significa hoy. Rechaza una fecha imposible o posterior a hoy. */
export function revisarFechaEfectiva(
  valor: string | undefined,
  hoy: Date,
): { ok: true; fecha: Date } | { ok: false; error: string } {
  const texto = (valor ?? "").trim();
  const base = texto === "" ? diaUtc(hoy).toISOString().slice(0, 10) : texto;
  const partes = /^(\d{4})-(\d{2})-(\d{2})$/.exec(base);
  if (!partes) return { ok: false, error: FECHA_INVALIDA };
  const anio = Number(partes[1]);
  const mes = Number(partes[2]);
  const dia = Number(partes[3]);
  const fecha = new Date(Date.UTC(anio, mes - 1, dia));
  if (fecha.getUTCFullYear() !== anio || fecha.getUTCMonth() !== mes - 1 || fecha.getUTCDate() !== dia) {
    return { ok: false, error: FECHA_INVALIDA };
  }
  if (fecha > diaUtc(hoy)) return { ok: false, error: FECHA_FUTURA };
  return { ok: true, fecha };
}

export function entradaAlta(profesorId: number, fechaEfectiva: Date): EntradaHistorial {
  return { tipo: "ALTA_INTEGRANTE", profesorId, liderAnteriorId: null, fechaEfectiva };
}

export function entradaBaja(profesorId: number, fechaEfectiva: Date): EntradaHistorial {
  return { tipo: "BAJA_INTEGRANTE", profesorId, liderAnteriorId: null, fechaEfectiva };
}

/** `profesorId` es el líder nuevo; null si el cuerpo se queda sin líder. */
export function entradaCambioLider(
  profesorId: number | null,
  liderAnteriorId: number | null,
  fechaEfectiva: Date,
): EntradaHistorial {
  return { tipo: "CAMBIO_LIDER", profesorId, liderAnteriorId, fechaEfectiva };
}

/** Cambiar el profesor del vínculo es una baja y un alta con la misma fecha. Si no cambia, no hay entradas. */
export function textoHistorial(tipo: TipoHistorialCa, profesor: string | null, liderAnterior: string | null) {
  const persona = profesor ?? "una persona que ya no está en el directorio";
  if (tipo === "ALTA_INTEGRANTE") return `Alta de ${persona}`;
  if (tipo === "BAJA_INTEGRANTE") return `Baja de ${persona}`;
  return `De ${liderAnterior ?? "sin líder"} a ${profesor ?? "sin líder"}`;
}

export function entradasDeEdicion(profesorIdActual: number, profesorIdNuevo: number, fechaEfectiva: Date): EntradaHistorial[] {
  if (profesorIdActual === profesorIdNuevo) return [];
  return [entradaBaja(profesorIdActual, fechaEfectiva), entradaAlta(profesorIdNuevo, fechaEfectiva)];
}
