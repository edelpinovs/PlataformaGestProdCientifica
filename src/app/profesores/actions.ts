"use server";

import { revalidatePath } from "next/cache";
import { redirect, RedirectType } from "next/navigation";
import type { EstadoFila } from "@/components/fila-editable";
import type { EstadoAlta } from "@/components/modal-alta-logica";
import { Prisma } from "@/generated/prisma/client";
import { requireModulo } from "@/lib/auth/session";
import { registrarAuditoria } from "@/lib/auditoria";
import { prisma } from "@/lib/prisma";
import { eventoAuditoria, resumenEliminacion } from "@/modules/administracion/auditoria";
import {
  buscarDuplicadoProfesor,
  datosProfesor,
  filtroCandidatosDuplicado,
  idDeFormulario,
  mensajeUnicidadPrisma,
  motivoProfesorNoEliminable,
  registrarProfesor,
  type UsoProfesor,
} from "@/modules/profesores/profesores";
import type { DatosDetalleProfesor } from "@/modules/profesores/profesores-detalle";
import { calcularAcumuladosProfesor } from "@/modules/reconocimientos/acumulados";
import { ordenarPeriodosProdep, ordenarPeriodosSnii } from "@/modules/reconocimientos/historial";

export type CampoProfesor =
  | "codigo"
  | "nombres"
  | "apellidos"
  | "correo"
  | "genero"
  | "tipoContratacion"
  | "estatusLaboral"
  | "goceDeSueldo"
  | "departamentoId"
  | "gradoId"
  | "cvu"
  | "orcid"
  | "scholarId"
  | "scopusId";

export type EstadoProfesor = {
  error?: string;
  campo?: CampoProfesor;
  registrado?: string;
  valores?: Record<string, string>;
};

const CAMPOS: CampoProfesor[] = [
  "codigo",
  "nombres",
  "apellidos",
  "correo",
  "genero",
  "tipoContratacion",
  "estatusLaboral",
  "goceDeSueldo",
  "departamentoId",
  "gradoId",
  "cvu",
  "orcid",
  "scholarId",
  "scopusId",
];

const NO_EXISTE = "Ese profesor ya no existe en el directorio. Recarga la página.";
const CATALOGO_AUSENTE = "El departamento o el grado elegido ya no existe. Recarga la página.";

function valoresDe(formData: FormData) {
  return Object.fromEntries(CAMPOS.map((k) => [k, String(formData.get(k) ?? "")]));
}

function usoDeConteo(
  perfil: boolean,
  conteo: {
    reconocimientosSnii: number;
    reconocimientosProdep: number;
    cuerposAcademicos: number;
    cuerposLiderados: number;
    lgacs: number;
    participaciones: number;
    autorias: number;
    cortesEscaneo: number;
    programas: number;
  },
): UsoProfesor {
  return {
    perfil: perfil ? 1 : 0,
    reconocimientos: conteo.reconocimientosSnii + conteo.reconocimientosProdep,
    cuerpos: conteo.cuerposAcademicos,
    liderazgos: conteo.cuerposLiderados,
    lgacs: conteo.lgacs,
    participaciones: conteo.participaciones,
    autorias: conteo.autorias,
    cortes: conteo.cortesEscaneo,
    programas: conteo.programas,
  };
}

const seleccionUso = {
  reconocimientosSnii: true,
  reconocimientosProdep: true,
  cuerposAcademicos: true,
  cuerposLiderados: true,
  lgacs: true,
  participaciones: true,
  autorias: true,
  cortesEscaneo: true,
  programas: true,
} as const;

const sinRelaciones = {
  perfil: { is: null },
  reconocimientosSnii: { none: {} },
  reconocimientosProdep: { none: {} },
  cuerposAcademicos: { none: {} },
  cuerposLiderados: { none: {} },
  lgacs: { none: {} },
  participaciones: { none: {} },
  autorias: { none: {} },
  cortesEscaneo: { none: {} },
  programas: { none: {} },
} as const;

const SELECCION_UNICIDAD = {
  id: true,
  codigo: true,
  correo: true,
  orcid: true,
  scholarId: true,
  scopusId: true,
  cvu: true,
} as const;

function errorPrisma(e: unknown, valores: Record<string, string>): EstadoProfesor | null {
  if (!(e instanceof Prisma.PrismaClientKnownRequestError)) return null;
  if (e.code === "P2002") {
    const duplicado = mensajeUnicidadPrisma(e.meta);
    return duplicado.campo
      ? { error: duplicado.mensaje, campo: duplicado.campo, valores }
      : { error: duplicado.mensaje, valores };
  }
  if (e.code === "P2003") return { error: CATALOGO_AUSENTE, valores };
  if (e.code === "P2025") return { error: NO_EXISTE };
  return null;
}

// Reglas del alta (RF-004), comunes al formulario de página y al modal. Quien la llama
// ya exigió el permiso del módulo.
async function registrar(formData: FormData): Promise<EstadoProfesor> {
  const valores = valoresDe(formData);
  const datos = registrarProfesor.safeParse(valores);
  if (!datos.success) {
    const issue = datos.error.issues[0];
    return { error: issue.message, campo: issue.path[0] as CampoProfesor, valores };
  }

  const existentes = await prisma.profesor.findMany({
    where: { OR: filtroCandidatosDuplicado(datos.data) },
    select: SELECCION_UNICIDAD,
  });
  const duplicado = buscarDuplicadoProfesor(datos.data, existentes);
  if (duplicado) return { error: duplicado.mensaje, campo: duplicado.campo, valores };

  try {
    await prisma.profesor.create({ data: datosProfesor(datos.data) });
  } catch (e) {
    const prismaError = errorPrisma(e, valores);
    if (prismaError) return prismaError;
    throw e;
  }

  revalidatePath("/profesores");
  return { registrado: `${datos.data.nombres} ${datos.data.apellidos}` };
}

// CU-004: el administrador registra un profesor investigador (RF-004).
export async function crearProfesor(_: EstadoProfesor, formData: FormData): Promise<EstadoProfesor> {
  await requireModulo("profesores");
  return registrar(formData);
}

// D-214 · piloto D-216: el mismo alta, devuelta con el contrato de `ModalAlta`. No redirige: solo
// un `exito` confirmado por el servidor cierra el modal; un error conserva los valores.
export async function crearProfesorEnModal(_: EstadoAlta, formData: FormData): Promise<EstadoAlta> {
  await requireModulo("profesores");
  const resultado = await registrar(formData);
  if (resultado.registrado) return { exito: `Se registró a ${resultado.registrado} correctamente.` };
  return {
    error: resultado.error ?? "No se pudo registrar al profesor. Revisa los datos e inténtalo de nuevo.",
    campo: resultado.campo,
    valores: resultado.valores,
  };
}

// #59: cambia el perfil con las mismas reglas del registro.
export async function editarProfesor(_: EstadoFila, formData: FormData): Promise<EstadoFila> {
  await requireModulo("profesores");

  const id = idDeFormulario(formData);
  if (!id) return { error: NO_EXISTE };

  const valores = valoresDe(formData);
  const datos = registrarProfesor.safeParse(valores);
  if (!datos.success) {
    const issue = datos.error.issues[0];
    return { error: issue.message, campo: String(issue.path[0]), valores };
  }

  const actual = await prisma.profesor.findUnique({ where: { id }, select: { id: true } });
  if (!actual) return { error: NO_EXISTE };
  const existentes = await prisma.profesor.findMany({
    where: { OR: filtroCandidatosDuplicado(datos.data) },
    select: SELECCION_UNICIDAD,
  });
  const duplicado = buscarDuplicadoProfesor(datos.data, existentes, id);
  if (duplicado) return { error: duplicado.mensaje, campo: duplicado.campo, valores };

  try {
    await prisma.profesor.update({ where: { id }, data: datosProfesor(datos.data) });
  } catch (e) {
    const prismaError = errorPrisma(e, valores);
    if (prismaError) return prismaError;
    throw e;
  }

  revalidatePath("/profesores");
  redirect(
    `/profesores?editado=${encodeURIComponent(`${datos.data.nombres} ${datos.data.apellidos}`)}`,
    RedirectType.replace,
  );
}

// #59: elimina un profesor solo si no tiene perfil, reconocimientos, producción u otras relaciones.
// El borrado y su constancia van en la misma transacción: si la bitácora falla, el profesor sigue.
export async function eliminarProfesor(_: EstadoFila, formData: FormData): Promise<EstadoFila> {
  const actor = await requireModulo("profesores");

  const id = idDeFormulario(formData);
  if (!id) return { error: NO_EXISTE };

  const actual = await prisma.profesor.findUnique({
    where: { id },
    select: {
      codigo: true,
      nombres: true,
      apellidos: true,
      perfil: { select: { id: true } },
      _count: { select: seleccionUso },
    },
  });
  if (!actual) return { error: NO_EXISTE };

  const nombre = `${actual.nombres} ${actual.apellidos}`;
  const motivo = motivoProfesorNoEliminable(nombre, usoDeConteo(Boolean(actual.perfil), actual._count));
  if (motivo) return { error: motivo };

  let borrados = 0;
  try {
    // Interactiva: la constancia solo se escribe si el borrado quitó la fila. Un conteo de 0
    // (alguien lo relacionó en ese instante) no deja un evento de un borrado que no ocurrió.
    borrados = await prisma.$transaction(async (tx) => {
      const resultado = await tx.profesor.deleteMany({ where: { id, ...sinRelaciones } });
      if (resultado.count === 0) return 0;
      await registrarAuditoria(
        tx,
        eventoAuditoria(
          "registro.eliminado",
          actor,
          { tipo: "Profesor", id: String(id) },
          resumenEliminacion("el profesor", actual.codigo),
          "profesores",
        ),
      );
      return resultado.count;
    });
  } catch (e) {
    if (!(e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2003")) throw e;
  }
  if (borrados === 0) {
    const ahora = await prisma.profesor.findUnique({
      where: { id },
      select: { perfil: { select: { id: true } }, _count: { select: seleccionUso } },
    });
    if (!ahora) return { error: NO_EXISTE };
    return {
      error:
        motivoProfesorNoEliminable(nombre, usoDeConteo(Boolean(ahora.perfil), ahora._count)) ??
        `No se puede eliminar a «${nombre}»: tiene otros registros relacionados. Quita esas relaciones antes de eliminarlo.`,
    };
  }

  revalidatePath("/profesores");
  redirect(`/profesores?eliminado=${encodeURIComponent(nombre)}`, RedirectType.replace);
}

const seleccionDetalle = {
  reconocimientosSnii: true,
  reconocimientosProdep: true,
  cuerposAcademicos: true,
  cuerposLiderados: true,
  lgacs: true,
  participaciones: true,
  autorias: true,
  programas: true,
} as const;

// #341: lectura del detalle. La página ya exigió el módulo; esta acción lo exige otra vez
// para que no se pueda consultar un profesor sin permiso.
export async function leerDetalleProfesor(id: number): Promise<DatosDetalleProfesor | null> {
  await requireModulo("profesores");
  const fila = await prisma.profesor.findUnique({
    where: { id },
    include: {
      grado: { select: { nombre: true, nomenclatura: true } },
      departamento: { select: { nombre: true, division: { select: { nombre: true } } } },
      perfil: { select: { id: true } },
      reconocimientosSnii: {
        select: { id: true, nivel: true, tipoParticipacion: true, resultado: true, inicio: true, fin: true },
      },
      reconocimientosProdep: {
        select: { id: true, tipoSolicitud: true, resultado: true, inicio: true, fin: true },
      },
      _count: { select: seleccionDetalle },
    },
  });
  if (!fila) return null;
  const acumulados = calcularAcumuladosProfesor(
    fila.reconocimientosSnii.map((reconocimiento) => ({
      inicio: reconocimiento.inicio,
      fin: reconocimiento.fin,
      resultado: reconocimiento.resultado,
      esRenovacion: reconocimiento.tipoParticipacion === "RENOVACION",
    })),
    fila.reconocimientosProdep.map((reconocimiento) => ({
      inicio: reconocimiento.inicio,
      fin: reconocimiento.fin,
      resultado: reconocimiento.resultado,
      esRenovacion: reconocimiento.tipoSolicitud === "RENOVACION",
    })),
  );
  return {
    codigo: fila.codigo,
    nombres: fila.nombres,
    apellidos: fila.apellidos,
    correo: fila.correo,
    genero: fila.genero,
    tipoContratacion: fila.tipoContratacion,
    estatusLaboral: fila.estatusLaboral,
    goceDeSueldo: fila.goceDeSueldo,
    grado: fila.grado,
    departamento: fila.departamento
      ? { nombre: fila.departamento.nombre, division: fila.departamento.division?.nombre ?? null }
      : null,
    cvu: fila.cvu,
    orcid: fila.orcid,
    scopusId: fila.scopusId,
    scholarId: fila.scholarId,
    creadoEn: fila.creadoEn,
    actualizadoEn: fila.actualizadoEn,
    perfil: fila.perfil !== null,
    reconocimientosSnii: fila._count.reconocimientosSnii,
    reconocimientosProdep: fila._count.reconocimientosProdep,
    historialSnii: ordenarPeriodosSnii(fila.reconocimientosSnii),
    historialProdep: ordenarPeriodosProdep(fila.reconocimientosProdep),
    cuerpos: fila._count.cuerposAcademicos,
    liderazgos: fila._count.cuerposLiderados,
    lgacs: fila._count.lgacs,
    participaciones: fila._count.participaciones,
    autorias: fila._count.autorias,
    programas: fila._count.programas,
    acumulados,
  };
}
