import type { Prisma } from "@/generated/prisma/client";
import { escaparBusqueda, ordenarPor, type ConsultaListado, type DefinicionListado } from "@/lib/listados/consulta";
import { PROGRAMAS } from "./carga";

// Issue 113 (D-009): «Historial de cargas» de /convocatorias, paginado de 10 en 10, con búsqueda
// libre, orden por columna y filtros de estado y programa. Antes mostraba solo las 10 más recientes
// y, desde la carga 11, las anteriores no se podían ver ni eliminar.

export const ESTADOS_CARGA = ["PROCESANDO", "EN_REVISION", "CONFIRMADA", "FALLIDA"] as const;

export const ETIQUETAS_ESTADO_CARGA: Record<(typeof ESTADOS_CARGA)[number], string> = {
  PROCESANDO: "Procesando", EN_REVISION: "En revisión", CONFIRMADA: "Confirmada", FALLIDA: "Fallida",
};

export const LISTADO_HISTORIAL: DefinicionListado = {
  columnas: ["convocatoria", "archivo", "estado", "fecha"],
  ordenInicial: { columna: "fecha", dir: "desc" },
  filtros: { estado: ESTADOS_CARGA, programa: PROGRAMAS },
};

export const COLUMNAS_HISTORIAL = [
  { clave: "convocatoria", texto: "Convocatoria" },
  { clave: "archivo", texto: "Archivo" },
  { clave: "estado", texto: "Estado" },
  { clave: "fecha", texto: "Fecha" },
];

const sinAcentos = (texto: string) => texto.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
/** El archivo se guarda normalizado («resultados-snii-2026.pdf», como nombreSeguro): la palabra se compara también así. */
const comoSeGuarda = (texto: string) => sinAcentos(texto).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
const contiene = (texto: string) => ({ archivoRuta: { contains: texto, mode: "insensitive" as const } });

/** Lo que la fila muestra y que esta palabra puede ser: el archivo, el programa, el año o el estado. */
function condicionesDePalabra(palabra: string): Prisma.CargaResultadosWhereInput[] {
  const condiciones: Prisma.CargaResultadosWhereInput[] = [contiene(escaparBusqueda(palabra))];
  const normalizada = comoSeGuarda(palabra);
  if (normalizada && normalizada !== palabra.toLowerCase()) condiciones.push(contiene(normalizada));
  const buscada = sinAcentos(palabra);
  for (const programa of PROGRAMAS) {
    if (programa.toLowerCase().includes(buscada)) condiciones.push({ convocatoria: { is: { programa } } });
  }
  if (/^\d{4}$/.test(palabra)) condiciones.push({ convocatoria: { is: { anio: Number(palabra) } } });
  for (const estado of ESTADOS_CARGA) {
    if (sinAcentos(ETIQUETAS_ESTADO_CARGA[estado]).includes(buscada)) condiciones.push({ estado });
  }
  return condiciones;
}

export function filtroHistorial(consulta: ConsultaListado): Prisma.CargaResultadosWhereInput {
  // Cada palabra debe aparecer en algo de la fila: «snii 2026» es SNII y además 2026.
  const palabras = consulta.q.trim().split(/\s+/).filter(Boolean);
  const estado = ESTADOS_CARGA.find((valor) => valor === consulta.filtros.estado);
  const programa = PROGRAMAS.find((valor) => valor === consulta.filtros.programa);
  return {
    ...(palabras.length ? { AND: palabras.map((palabra) => ({ OR: condicionesDePalabra(palabra) })) } : {}),
    ...(estado ? { estado } : {}),
    ...(programa ? { convocatoria: { is: { programa } } } : {}),
  };
}

export function ordenHistorial(consulta: ConsultaListado) {
  return ordenarPor(consulta, {
    convocatoria: (dir) => ({ convocatoria: { anio: dir } }),
    // La ruta empieza con programa y año (rutaArchivo); Prisma no ordena por el nombre que se muestra.
    archivo: (dir) => ({ archivoRuta: dir }),
    estado: (dir) => ({ estado: dir }),
    fecha: (dir) => ({ creadaEn: dir }),
  });
}
