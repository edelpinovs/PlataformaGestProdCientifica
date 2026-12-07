// Copia base de datos, usuarios (con su contraseña) y archivos de Supabase a la instalación propia.
// Se ejecuta con `pgpc migrar-datos <origen.env> [--reemplazar]`. El origen solo se lee.
// Imprime únicamente conteos: nunca datos de personas.
import { readFileSync } from "node:fs";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { Client } from "pg";
import {
  citar,
  columnasComunes,
  consultaInsercion,
  migracionesFaltantes,
  nombreCompleto,
  validarDestino,
  type Tabla,
} from "./lib/migracion";

const LOTE = 500;
const USUARIOS: Tabla[] = [
  { esquema: "auth", nombre: "users" },
  { esquema: "auth", nombre: "identities" },
];

function requerida(nombre: string): string {
  const valor = process.env[nombre];
  if (!valor) throw new Error(`Falta la variable ${nombre}.`);
  return valor;
}

function clienteOrigen(direccion: string) {
  const url = new URL(direccion);
  const enSupabase = /\.supabase\.(co|com)$/.test(url.hostname);
  url.searchParams.delete("pgbouncer");
  url.searchParams.delete("sslmode");
  // Supabase firma con su propia autoridad: con ORIGEN_CA se verifica; sin ella, la conexión va cifrada sin verificar.
  const ca = process.env.ORIGEN_CA;
  const ssl = !enSupabase ? undefined : ca ? { ca: readFileSync(ca, "utf8") } : { rejectUnauthorized: false };
  return new Client({ connectionString: url.toString(), ssl });
}

async function columnas(base: Client, tabla: Tabla): Promise<string[]> {
  const { rows } = await base.query<{ column_name: string }>(
    `SELECT column_name FROM information_schema.columns
     WHERE table_schema = $1 AND table_name = $2 AND is_generated = 'NEVER' ORDER BY ordinal_position`,
    [tabla.esquema, tabla.nombre],
  );
  return rows.map((fila) => fila.column_name);
}

async function migraciones(base: Client): Promise<string[]> {
  const { rows } = await base.query<{ migration_name: string }>(
    "SELECT migration_name FROM public._prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL",
  );
  return rows.map((fila) => fila.migration_name);
}

async function contar(base: Client, tabla: Tabla): Promise<number> {
  const { rows } = await base.query<{ n: string }>(`SELECT count(*) AS n FROM ${nombreCompleto(tabla)}`);
  return Number(rows[0].n);
}

async function copiarTabla(origen: Client, destino: Client, tabla: Tabla) {
  const { comunes, sinDestino } = columnasComunes(await columnas(origen, tabla), await columnas(destino, tabla));
  if (!comunes.length) throw new Error(`No existe la tabla ${tabla.esquema}.${tabla.nombre} en el destino.`);
  if (sinDestino.length) {
    if (tabla.esquema === "public") throw new Error(`Faltan columnas en ${tabla.nombre}: ${sinDestino.join(", ")}.`);
    console.log(`  Aviso: ${tabla.nombre} omite columnas que esta versión no tiene: ${sinDestino.join(", ")}.`);
  }
  const insercion = consultaInsercion(tabla, comunes);
  await origen.query(`DECLARE filas CURSOR FOR SELECT to_jsonb(t)::text AS fila FROM ${nombreCompleto(tabla)} t`);
  for (;;) {
    const { rows } = await origen.query<{ fila: string }>(`FETCH ${LOTE} FROM filas`);
    if (!rows.length) break;
    await destino.query(insercion, [`[${rows.map((r) => r.fila).join(",")}]`]);
  }
  await origen.query("CLOSE filas");
}

async function copiarBase(origen: Client, destino: Client, reemplazar: boolean) {
  const faltan = migracionesFaltantes(await migraciones(origen), await migraciones(destino));
  if (faltan.length) throw new Error(`Actualiza la instalación antes: faltan las migraciones ${faltan.join(", ")}.`);
  if (!reemplazar && (await contar(destino, USUARIOS[0])) > 0) {
    throw new Error("La instalación ya tiene usuarios. Para reemplazarlos añade --reemplazar.");
  }

  const { rows } = await origen.query<{ tablename: string }>(
    "SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations' ORDER BY 1",
  );
  const tablas: Tabla[] = [...USUARIOS, ...rows.map((fila) => ({ esquema: "public", nombre: fila.tablename }))];

  await destino.query("BEGIN");
  // Sin comprobar llaves foráneas mientras se copia: el orden de las tablas deja de importar.
  await destino.query("SET LOCAL session_replication_role = replica");
  await destino.query(`TRUNCATE ${tablas.map(nombreCompleto).join(", ")} CASCADE`);
  for (const tabla of tablas) {
    await copiarTabla(origen, destino, tabla);
    const [antes, despues] = [await contar(origen, tabla), await contar(destino, tabla)];
    if (antes !== despues) throw new Error(`${tabla.nombre}: ${antes} filas en el origen y ${despues} en el destino.`);
    console.log(`  ${tabla.esquema}.${tabla.nombre}: ${despues}`);
  }
  const secuencias = await origen.query<{ sequencename: string; last_value: string }>(
    "SELECT sequencename, last_value FROM pg_sequences WHERE schemaname = 'public' AND last_value IS NOT NULL",
  );
  for (const s of secuencias.rows) {
    await destino.query("SELECT setval($1::regclass, $2::bigint, true)", [`public.${citar(s.sequencename)}`, s.last_value]);
  }
  await destino.query("COMMIT");
}

type Archivo = { ruta: string; tipo: string | undefined };

async function listar(supabase: SupabaseClient, bucket: string, carpeta = ""): Promise<Archivo[]> {
  const archivos: Archivo[] = [];
  for (let desde = 0; ; desde += LOTE) {
    const { data, error } = await supabase.storage.from(bucket).list(carpeta, { limit: LOTE, offset: desde });
    if (error) throw error;
    for (const elemento of data) {
      const ruta = carpeta ? `${carpeta}/${elemento.name}` : elemento.name;
      // Las carpetas llegan sin id.
      if (elemento.id) archivos.push({ ruta, tipo: elemento.metadata?.mimetype });
      else archivos.push(...(await listar(supabase, bucket, ruta)));
    }
    if (data.length < LOTE) return archivos;
  }
}

async function copiarArchivos(origen: SupabaseClient, destino: SupabaseClient) {
  const { data: buckets, error } = await origen.storage.listBuckets();
  if (error) throw error;
  for (const bucket of buckets) {
    const archivos = await listar(origen, bucket.id);
    for (const archivo of archivos) {
      const descarga = await origen.storage.from(bucket.id).download(archivo.ruta);
      if (descarga.error) throw descarga.error;
      const subida = await destino.storage
        .from(bucket.id)
        .upload(archivo.ruta, descarga.data, { contentType: archivo.tipo, upsert: true });
      if (subida.error) throw subida.error;
    }
    console.log(`  Archivos en ${bucket.id}: ${archivos.length}`);
  }
}

async function main() {
  const urlOrigen = requerida("ORIGEN_URL");
  const urlDestino = requerida("DESTINO_URL");
  validarDestino(urlDestino, urlOrigen);
  const sinSesion = { auth: { persistSession: false, autoRefreshToken: false } };
  const apiOrigen = createClient(requerida("ORIGEN_SUPABASE_URL"), requerida("ORIGEN_SUPABASE_SECRET_KEY"), sinSesion);
  const apiDestino = createClient(requerida("NEXT_PUBLIC_SUPABASE_URL"), requerida("SUPABASE_SECRET_KEY"), sinSesion);

  const origen = clienteOrigen(urlOrigen);
  const destino = new Client({ connectionString: urlDestino });
  await origen.connect();
  await destino.connect();
  try {
    // Una sola foto del origen, de solo lectura.
    await origen.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
    console.log("Base de datos y usuarios:");
    await copiarBase(origen, destino, process.argv.includes("--reemplazar"));
    await origen.query("COMMIT");
  } finally {
    // Cerrar sin COMMIT deshace la copia a medias.
    await origen.end();
    await destino.end();
  }
  await copiarArchivos(apiOrigen, apiDestino);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
