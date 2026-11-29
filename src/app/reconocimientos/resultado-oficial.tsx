import { ETIQUETA_RESULTADO_OFICIAL, EXPLICACION_RESULTADO_OFICIAL } from "@/modules/reconocimientos/resultado-oficial";

// Issue 439: ocupa el lugar de Editar y Eliminar en las filas de SNII y PRODEP que vienen de una
// convocatoria. En escritorio la explicación va en el `title`; en celular, donde no hay cursor, se lee
// debajo de la etiqueta. Los lectores de pantalla la oyen una sola vez.
export function ResultadoOficial() {
  return (
    <span className="flex flex-col items-start gap-1 sm:inline-flex sm:items-end">
      <span title={EXPLICACION_RESULTADO_OFICIAL}
        className="rounded-full bg-superficie-alt px-2.5 py-1 text-xs font-medium text-texto-2">
        {ETIQUETA_RESULTADO_OFICIAL}
        <span className="sr-only">: {EXPLICACION_RESULTADO_OFICIAL}</span>
      </span>
      <span className="text-xs text-texto-3 sm:hidden" aria-hidden="true">{EXPLICACION_RESULTADO_OFICIAL}</span>
    </span>
  );
}
