"use client";

import { useActionState } from "react";
import { ModalAlta } from "@/components/modal-alta";
import { SelectorProfesor } from "@/components/selector-profesor";
import { Aviso, claseBoton, claseCampo, claseEtiqueta } from "@/components/ui";
import type { OpcionProfesor as OpcionSelector } from "@/lib/selectores/profesor";
import { agruparCandidatos } from "@/modules/cuerpos-academicos/integrantes";
import { asignarIntegrante, guardarLider, type EstadoLider } from "./actions";

export type OpcionProfesor = { id: number; etiqueta: string; prodepActivo: boolean };

export function OpcionesProfesor({ candidatos }: { candidatos: OpcionProfesor[] }) {
  const { conProdep, sinProdep } = agruparCandidatos(candidatos);
  return (
    <>
      {conProdep.length > 0 && (
        <optgroup label="Con PRODEP activo">
          {conProdep.map((p) => (
            <option key={p.id} value={p.id}>{p.etiqueta}</option>
          ))}
        </optgroup>
      )}
      {sinProdep.length > 0 && (
        <optgroup label="Sin PRODEP vigente">
          {sinProdep.map((p) => (
            <option key={p.id} value={p.id}>{p.etiqueta}</option>
          ))}
        </optgroup>
      )}
    </>
  );
}

/** D-214 y D-215: el alta de un integrante se abre en un modal y elige con búsqueda. */
export function RegistrarIntegrante({
  cuerpoId,
  opciones,
  primero = false,
}: {
  cuerpoId: number;
  opciones: OpcionSelector[];
  /** Sin integrantes, el selector solo recibe a quien tiene PRODEP vigente. */
  primero?: boolean;
}) {
  return (
    <ModalAlta
      titulo="Registrar integrante"
      textoBoton="Registrar integrante"
      descripcion={primero
        ? "El primer integrante debe tener PRODEP vigente. Aquí solo aparecen quienes lo tienen."
        : "Solo profesores de tiempo completo y activos. El servidor vuelve a comprobarlo al guardar."}
      accion={asignarIntegrante}
    >
      {({ estado, enviando, valor, marcarCambios }) => (
        <>
          <input type="hidden" name="cuerpoId" value={cuerpoId} />
          <SelectorProfesor
            opciones={opciones}
            etiqueta="Profesor de tiempo completo"
            valorInicial={Number(valor("profesorId")) || undefined}
            deshabilitado={enviando}
            alSeleccionar={() => marcarCambios()}
            error={estado.campo === "profesorId" ? estado.error : undefined}
          />
        </>
      )}
    </ModalAlta>
  );
}

export function FormularioLider({
  cuerpoId,
  integrantes,
  liderId,
}: {
  cuerpoId: number;
  integrantes: { profesorId: number; nombre: string }[];
  liderId: number | null;
}) {
  const [estado, accion, enviando] = useActionState<EstadoLider, FormData>(guardarLider, {});
  const valor = estado.valores?.profesorId ?? (liderId ? String(liderId) : "");

  return (
    <form key={estado.designado ?? estado.error ?? "lider"} action={accion} className="flex flex-col gap-3">
      <input type="hidden" name="cuerpoId" value={cuerpoId} />
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
        <label className={`${claseEtiqueta} flex-1`}>
          Integrante líder
          <select name="profesorId" required defaultValue={valor}
            aria-invalid={estado.campo === "profesorId"} className={claseCampo(estado.campo === "profesorId")}>
            <option value="" disabled>Elige un integrante</option>
            {integrantes.map((i) => (
              <option key={i.profesorId} value={i.profesorId}>{i.nombre}</option>
            ))}
          </select>
        </label>
        <button type="submit" disabled={enviando} className={claseBoton}>
          {enviando ? "Guardando…" : "Designar"}
        </button>
      </div>
      {estado.error && <Aviso tipo="error">{estado.error}</Aviso>}
      {estado.designado && <Aviso tipo="exito">{estado.designado}</Aviso>}
    </form>
  );
}
