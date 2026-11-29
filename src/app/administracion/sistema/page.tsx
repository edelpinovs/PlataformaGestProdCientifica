import { estadoConfiguracionScopus } from "@/app/produccion/configuracion-scopus";
import { Marco } from "@/components/marco";
import { EtiquetaEstado, Panel } from "@/components/ui";
import { requireModulo } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { createClient } from "@/lib/supabase/server";
import { BUCKET } from "@/modules/convocatorias/carga";
import {
  comprobarFuente,
  comprobarServicio,
  detalleComprobacion,
  esperarConLimite,
  FUENTES_COMPROBABLES,
  FUENTES_SIN_COMPROBAR,
  LIMITE_COMPROBACION_MS,
  LIMITE_FUENTES_MS,
  nombreEntorno,
  versionCorta,
} from "@/modules/administracion/sistema";

// Estado del sistema, solo lectura. Nunca muestra valores de variables de entorno ni claves:
// solo si algo está configurado o responde. Cada comprobación tiene su tiempo límite y corre en paralelo,
// así que la página responde aunque la base, el almacenamiento o una fuente externa no contesten (issue 279).
export default async function SistemaPage() {
  const perfil = await requireModulo("administracion");

  // La clave de Scopus se lee de la misma base: tiene el mismo tiempo límite que el ping, para que una
  // base que no contesta no deje la página colgada esperando esta lectura.
  const [base, lecturaScopus, almacenamiento, fuentes] = await Promise.all([
    comprobarServicio(() => prisma.$queryRaw`SELECT 1`),
    esperarConLimite(() => estadoConfiguracionScopus()),
    // Solo lectura: lista un archivo del bucket privado con la sesión de quien abre la página.
    comprobarServicio(async () => {
      const supabase = await createClient();
      const { error } = await supabase.storage.from(BUCKET).list("", { limit: 1 });
      if (error) throw new Error("almacenamiento");
    }),
    Promise.all(FUENTES_COMPROBABLES.map((fuente) => comprobarFuente(fuente.url))),
  ]);
  const scopus = lecturaScopus.ok ? lecturaScopus.valor : null;
  const entorno = nombreEntorno(process.env.VERCEL_ENV);
  const version = versionCorta(process.env.VERCEL_GIT_COMMIT_SHA);

  const filas = [
    {
      nombre: "Base de datos",
      estado: base.responde ? <EtiquetaEstado tipo="exito">Responde</EtiquetaEstado> : <EtiquetaEstado tipo="error">No responde</EtiquetaEstado>,
      detalle: base.responde
        ? `Respuesta en ${base.milisegundos} ms.`
        : base.agotado
          ? `No respondió en ${LIMITE_COMPROBACION_MS / 1000} segundos. Revisa la conexión.`
          : "No se pudo consultar la base. Revisa la conexión.",
    },
    {
      nombre: "Almacenamiento de archivos",
      estado: almacenamiento.responde ? <EtiquetaEstado tipo="exito">Responde</EtiquetaEstado> : <EtiquetaEstado tipo="error">No responde</EtiquetaEstado>,
      detalle: almacenamiento.responde
        ? `Archivos de convocatorias. ${detalleComprobacion(almacenamiento, LIMITE_COMPROBACION_MS)}`
        : `Archivos de convocatorias. ${detalleComprobacion(almacenamiento, LIMITE_COMPROBACION_MS)} Sin él no se pueden cargar resultados oficiales.`,
    },
    {
      nombre: "Clave de Scopus",
      estado: !scopus
        ? <EtiquetaEstado tipo="aviso">No se pudo comprobar</EtiquetaEstado>
        : scopus.configurada
          ? <EtiquetaEstado tipo="exito">Configurada</EtiquetaEstado>
          : <EtiquetaEstado tipo="aviso">Sin configurar</EtiquetaEstado>,
      detalle: !scopus
        ? "No se pudo leer la configuración. Revisa la conexión a la base."
        : scopus.configurada
          ? `Origen: ${scopus.origen.toLowerCase()}.`
          : "Sin la clave no se pueden buscar publicaciones en Scopus.",
    },
    {
      nombre: "Protección de claves",
      estado: !scopus
        ? <EtiquetaEstado tipo="aviso">No se pudo comprobar</EtiquetaEstado>
        : scopus.protegida
          ? <EtiquetaEstado tipo="exito">Activa</EtiquetaEstado>
          : <EtiquetaEstado tipo="aviso">No configurada</EtiquetaEstado>,
      detalle: "Cifrado con el que se guardan las claves de las fuentes externas.",
    },
  ];

  const filasFuentes = FUENTES_COMPROBABLES.map((fuente, i) => ({
    nombre: fuente.nombre,
    resultado: fuentes[i],
  }));

  return (
    <Marco correo={perfil.correo} rol={perfil.rol} activo="administracion" titulo="Estado del sistema"
      subtitulo="Qué está funcionando y qué falta configurar."
      volver={{ href: "/administracion", texto: "Administración" }}>
      <Panel titulo="Servicios" descripcion="Se comprueban al abrir la página, cada una con su tiempo límite.">
        <ul className="flex flex-col">
          {filas.map((f) => (
            <li key={f.nombre} className="flex flex-wrap items-center justify-between gap-3 border-b border-linea py-3 text-sm last:border-0">
              <div className="flex flex-col">
                <span className="text-texto">{f.nombre}</span>
                <span className="text-xs text-texto-3">{f.detalle}</span>
              </div>
              {f.estado}
            </li>
          ))}
        </ul>
      </Panel>

      <Panel titulo="Fuentes externas" descripcion={`Solo se comprueba que respondan; no se envía ningún dato. ${FUENTES_SIN_COMPROBAR}`}>
        <ul className="flex flex-col">
          {filasFuentes.map((f) => (
            <li key={f.nombre} className="flex flex-wrap items-center justify-between gap-3 border-b border-linea py-3 text-sm last:border-0">
              <div className="flex flex-col">
                <span className="text-texto">{f.nombre}</span>
                <span className="text-xs text-texto-3">{detalleComprobacion(f.resultado, LIMITE_FUENTES_MS)}</span>
              </div>
              {f.resultado.responde
                ? <EtiquetaEstado tipo="exito">Responde</EtiquetaEstado>
                : <EtiquetaEstado tipo="error">No responde</EtiquetaEstado>}
            </li>
          ))}
        </ul>
      </Panel>

      <Panel titulo="Versión">
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs text-texto-3">Entorno</dt>
            <dd className="text-texto">{entorno}</dd>
          </div>
          <div>
            <dt className="text-xs text-texto-3">Versión desplegada</dt>
            <dd className="font-mono text-texto">{version ?? "No disponible fuera de Vercel"}</dd>
          </div>
        </dl>
      </Panel>
    </Marco>
  );
}
