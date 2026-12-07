// Reglas puras de la copia de una instalación a otra (scripts/migrar-instalacion.ts).

export type Tabla = { esquema: string; nombre: string };

export const citar = (identificador: string) => `"${identificador.replaceAll('"', '""')}"`;
export const nombreCompleto = ({ esquema, nombre }: Tabla) => `${citar(esquema)}.${citar(nombre)}`;

// El borrado previo solo se permite contra la base interna de la instalación nueva: así este script
// no puede vaciar por error la base compartida de Supabase.
export function validarDestino(destino: string, origen: string): void {
  const d = new URL(destino);
  const o = new URL(origen);
  if (d.hostname !== "db") {
    throw new Error("El destino debe ser la base interna de la instalación propia (servidor «db»).");
  }
  if (d.hostname === o.hostname && (d.port || "5432") === (o.port || "5432") && d.pathname === o.pathname) {
    throw new Error("El origen y el destino son la misma base.");
  }
}

// Migraciones que el origen tiene aplicadas y el destino no.
export function migracionesFaltantes(origen: string[], destino: string[]): string[] {
  const aplicadas = new Set(destino);
  return origen.filter((migracion) => !aplicadas.has(migracion));
}

export function columnasComunes(origen: string[], destino: string[]) {
  const enDestino = new Set(destino);
  return {
    comunes: origen.filter((columna) => enDestino.has(columna)),
    sinDestino: origen.filter((columna) => !enDestino.has(columna)),
  };
}

// Las filas viajan como texto JSON y PostgreSQL las convierte a cada tipo, sin pasar por números de JavaScript.
export function consultaInsercion(tabla: Tabla, columnas: string[]): string {
  const nombre = nombreCompleto(tabla);
  const lista = columnas.map(citar).join(", ");
  return `INSERT INTO ${nombre} (${lista}) SELECT ${lista} FROM jsonb_populate_recordset(NULL::${nombre}, $1::jsonb)`;
}
