// Issue 439 (D-107): un reconocimiento que forma parte del resultado oficial de una convocatoria no se
// edita ni se elimina desde SNII o PRODEP. La fila lo dice en lugar de ofrecer acciones que se niegan.

export const ETIQUETA_RESULTADO_OFICIAL = "Resultado oficial";
export const EXPLICACION_RESULTADO_OFICIAL =
  "Viene del resultado oficial de una convocatoria; no se edita ni se elimina aquí.";

/** Verdadero si el reconocimiento se capturó a mano y por eso admite Editar y Eliminar. */
export function esModificable(reconocimiento: { convocatoriaId: number | null }): boolean {
  return reconocimiento.convocatoriaId === null;
}
