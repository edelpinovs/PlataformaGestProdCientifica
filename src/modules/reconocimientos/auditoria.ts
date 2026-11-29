import { resumenEliminacion } from "@/modules/administracion/auditoria";

// Constancia en la bitácora de auditoría (#277, #378) del borrado de un reconocimiento SNII o PRODEP.
// El resumen lleva solo el tipo, el id del reconocimiento y el código del profesor: nunca su nombre,
// correo ni teléfono (D-294).

export type TipoReconocimiento = "SNII" | "PRODEP";

/** Entidad que se anota en la bitácora para cada tipo de reconocimiento. */
export const ENTIDAD_RECONOCIMIENTO: Record<TipoReconocimiento, string> = {
  SNII: "ReconocimientoSnii",
  PRODEP: "ReconocimientoProdep",
};

export function resumenEliminacionReconocimiento(
  tipo: TipoReconocimiento,
  id: number,
  codigoProfesor: string,
): string {
  return resumenEliminacion(`el reconocimiento ${tipo}`, `${id} del profesor con código ${codigoProfesor}`);
}
