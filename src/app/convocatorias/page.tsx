import Link from "next/link";
import { BarraListado, EncabezadoOrdenable, PaginacionListado } from "@/components/listado";
import { requireModulo } from "@/lib/auth/session";
import { Marco } from "@/components/marco";
import { Aviso, claseBoton, claseBotonContorno, claseTabla, EstadoVacio, Icono, Panel } from "@/components/ui";
import { analizarListado, hayFiltrosActivos, paginar } from "@/lib/listados/consulta";
import { getModulo } from "@/modules/registry";
import { prisma } from "@/lib/prisma";
import { nombreDeRuta, PROGRAMAS, puedeVolverALeer } from "@/modules/convocatorias/carga";
import {
  COLUMNAS_HISTORIAL,
  ESTADOS_CARGA,
  ETIQUETAS_ESTADO_CARGA,
  filtroHistorial,
  LISTADO_HISTORIAL,
  ordenHistorial,
} from "@/modules/convocatorias/historial-listado";
import { leerResumen } from "@/modules/convocatorias/resumen";
import { FilaCarga } from "./fila";

const numero = new Intl.NumberFormat("es-MX");
const BASE = "/convocatorias";

// RF-017: las Server Actions de esta página lanzan la lectura del archivo con after(); un listado
// de ~270 páginas tarda unos segundos y la lectura sigue con el tiempo máximo de la página.
export const maxDuration = 300;

const ICONO_CARGA = "M4 16v1a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3v-1m-4-8-4-4m0 0L8 8m4-4v12";
const ICONO_CONVOCATORIA = "M7 3v3M17 3v3M4 8h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z";
const ICONO_CHECK = "M5 13l4 4L19 7";
const ICONO_RELOJ = "M12 6v6l4 2m6-2a10 10 0 1 1-20 0 10 10 0 0 1 20 0z";

export default async function Page({ searchParams }: PageProps<"/convocatorias">) {
  const perfil = await requireModulo("convocatorias");
  const modulo = getModulo("convocatorias");

  // Issue 113 (D-009): el historial se pagina, busca, ordena y filtra en la base con la pieza compartida.
  const parametros = await searchParams;
  const { consulta, errores } = analizarListado(LISTADO_HISTORIAL, parametros);
  const where = filtroHistorial(consulta);
  const totalFiltrado = await prisma.cargaResultados.count({ where });
  const paginacion = paginar(totalFiltrado, consulta);
  const contexto = { base: BASE, definicion: LISTADO_HISTORIAL, consulta: { ...consulta, pagina: paginacion.pagina } };

  const [cargas, totalCargas, totalConvocatorias, cargasConfirmadas, jobsPendientes] =
    await Promise.all([
      prisma.cargaResultados.findMany({
        where,
        include: { convocatoria: true },
        orderBy: ordenHistorial(consulta),
        skip: paginacion.salto,
        take: paginacion.tamanio,
      }),
      prisma.cargaResultados.count(),
      prisma.convocatoria.count(),
      prisma.cargaResultados.count({ where: { estado: "CONFIRMADA" } }),
      prisma.job.count({ where: { tipo: "carga-resultados", estado: { in: ["PENDIENTE", "EN_PROCESO"] } } }),
    ]);

  // RF-017: resultado de la lectura de cada carga mostrada (la tarea más reciente de cada una).
  const tareas = cargas.length
    ? await prisma.job.findMany({
        where: {
          tipo: "carga-resultados",
          OR: cargas.map((c) => ({ datos: { path: ["cargaId"], equals: c.id } })),
        },
        select: { datos: true, error: true, actualizadoEn: true },
        orderBy: { id: "desc" },
      })
    : [];
  const tareaDe = new Map<number, (typeof tareas)[number]>();
  for (const tarea of tareas) {
    const cargaId = (tarea.datos as { cargaId?: unknown } | null)?.cargaId;
    if (typeof cargaId === "number" && !tareaDe.has(cargaId)) tareaDe.set(cargaId, tarea);
  }
  const ahora = new Date();

  // Eliminar redirige aquí con el resultado (#59).
  const { eliminado, confirmada } = parametros;

  return (
    <Marco
      correo={perfil.correo}
      rol={perfil.rol}
      activo="convocatorias"
      titulo={modulo.nombre}
      subtitulo={modulo.descripcion}
    >
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Tarjeta
          titulo="Archivos cargados"
          valor={totalCargas}
          nota="resultados registrados"
          icono={ICONO_CARGA}
        />
        <Tarjeta
          titulo="Convocatorias"
          valor={totalConvocatorias}
          nota="SNII y PRODEP en BD"
          icono={ICONO_CONVOCATORIA}
        />
        <Tarjeta
          titulo="Confirmadas"
          valor={cargasConfirmadas}
          nota="conciliación aprobada"
          icono={ICONO_CHECK}
        />
        <Tarjeta
          titulo="En proceso"
          valor={jobsPendientes}
          nota="tareas en segundo plano"
          icono={ICONO_RELOJ}
        />
      </section>

      <Panel
        titulo="Carga de resultados oficiales"
        descripcion="Ingesta de archivos oficiales de convocatorias anuales (RF-016)"
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <p className="text-sm text-texto-2">
              Sube el documento publicado para SNII o PRODEP para iniciar el procesamiento,
              extracción y cruce con el profesorado de CUValles.
            </p>
            <div className="flex flex-wrap gap-2 pt-2 text-xs text-texto-3">
              <span className="flex items-center gap-1.5 rounded-full bg-superficie-alt px-2.5 py-1 font-medium">
                <span className="h-1.5 w-1.5 rounded-full bg-marca" />
                PDF y .xlsx
              </span>
              <span className="flex items-center gap-1.5 rounded-full bg-superficie-alt px-2.5 py-1 font-medium">
                <span className="h-1.5 w-1.5 rounded-full bg-marca" />
                Hasta 50 MB
              </span>
              <span className="flex items-center gap-1.5 rounded-full bg-superficie-alt px-2.5 py-1 font-medium">
                <span className="h-1.5 w-1.5 rounded-full bg-marca" />
                Procesamiento asíncrono
              </span>
            </div>
          </div>
          <div className="flex shrink-0 flex-col gap-2 sm:flex-row">
            {/* RF-018: participantes de cada convocatoria y su resultado. */}
            <Link href="/convocatorias/participantes" className={`${claseBotonContorno} text-center whitespace-nowrap`}>
              Participantes
            </Link>
            <Link
              href="/convocatorias/carga"
              className={`${claseBoton} text-center whitespace-nowrap`}
            >
              Subir resultados oficiales
            </Link>
          </div>
        </div>
      </Panel>

      <Panel
        titulo={`Historial de cargas (${numero.format(totalFiltrado)})`}
        descripcion="Archivos oficiales cargados; por omisión, del más reciente al más antiguo"
      >
        {/* RF-019: resultado de la confirmación de una carga. */}
        {typeof confirmada === "string" && (
          <div className="mb-4"><Aviso tipo="exito">Se confirmó la carga. {confirmada}.</Aviso></div>
        )}
        {typeof eliminado === "string" && (
          <div className="mb-4"><Aviso tipo="exito">Se eliminó la carga «{eliminado}».</Aviso></div>
        )}
        <div className="flex flex-col gap-4">
          <BarraListado
            {...contexto}
            columnas={COLUMNAS_HISTORIAL}
            errores={errores}
            etiquetaBusqueda="Buscar cargas"
            placeholder="Archivo, programa, año o estado"
            filtros={[
              { clave: "estado", etiqueta: "Estado", opciones: ESTADOS_CARGA.map((valor) => ({ valor, texto: ETIQUETAS_ESTADO_CARGA[valor] })) },
              { clave: "programa", etiqueta: "Programa", opciones: PROGRAMAS.map((valor) => ({ valor, texto: valor })) },
            ]}
          />
          {cargas.length === 0 ? (
            <EstadoVacio>
              {hayFiltrosActivos(consulta)
                ? "No hay cargas con esta búsqueda. Prueba con otro texto o limpia los filtros."
                : "Aún no hay archivos de resultados cargados."}
            </EstadoVacio>
          ) : (
            <table className={claseTabla.tabla}>
              <thead className={claseTabla.encabezado}>
                <tr>
                  <EncabezadoOrdenable {...contexto} columna="convocatoria" className={claseTabla.celdaEncabezado}>Convocatoria</EncabezadoOrdenable>
                  <EncabezadoOrdenable {...contexto} columna="archivo" className={`${claseTabla.celdaEncabezado} hidden sm:table-cell`}>Archivo</EncabezadoOrdenable>
                  <EncabezadoOrdenable {...contexto} columna="estado" className={`${claseTabla.celdaEncabezado} hidden sm:table-cell`}>Estado</EncabezadoOrdenable>
                  <EncabezadoOrdenable {...contexto} columna="fecha" className={`${claseTabla.celdaEncabezado} hidden sm:table-cell`}>Fecha</EncabezadoOrdenable>
                  <th className={`${claseTabla.celdaEncabezado} pr-0 text-right`}>
                    <span className="sr-only">Acciones</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {cargas.map((c) => {
                  const tarea = tareaDe.get(c.id);
                  const resumen = leerResumen(tarea?.datos);
                  return (
                    <FilaCarga
                      key={`${c.id}-${c.estado}`}
                      carga={{
                        id: c.id,
                        programa: c.convocatoria.programa,
                        anio: c.convocatoria.anio,
                        nombre: nombreDeRuta(c.archivoRuta),
                        estado: c.estado,
                        fecha: c.creadaEn.toLocaleDateString("es-MX", {
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                        }),
                        renglones: c.estado === "EN_REVISION" ? resumen?.renglones : undefined,
                        totalAvisos: c.estado === "EN_REVISION" ? resumen?.totalAvisos : undefined,
                        cruce: c.estado === "EN_REVISION" ? resumen?.cruce : undefined,
                        motivo: c.estado === "FALLIDA" ? (tarea?.error ?? undefined) : undefined,
                        volverALeer: puedeVolverALeer(c.estado, tarea?.actualizadoEn ?? null, ahora),
                      }}
                    />
                  );
                })}
              </tbody>
            </table>
          )}
          <PaginacionListado {...contexto} paginacion={paginacion} nombre="cargas" />
        </div>
      </Panel>
    </Marco>
  );
}

function Tarjeta({
  titulo,
  valor,
  nota,
  icono,
}: {
  titulo: string;
  valor: number;
  nota: string;
  icono: string;
}) {
  return (
    <article className="rounded-2xl bg-marca-tenue p-4">
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm text-texto-3">{titulo}</p>
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-superficie text-marca">
          <Icono d={icono} />
        </span>
      </div>
      <p className="mt-3 text-2xl font-semibold tracking-tight">{numero.format(valor)}</p>
      <p className="mt-1 text-xs text-texto-3">{nota}</p>
    </article>
  );
}
