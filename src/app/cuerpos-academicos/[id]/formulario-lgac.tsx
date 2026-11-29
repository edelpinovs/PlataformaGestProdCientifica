"use client";

import { ModalAlta } from "@/components/modal-alta";
import { claseCampo, claseEtiqueta } from "@/components/ui";
import { registrarLgac, type EstadoLgac } from "./actions";

export type IntegranteLgac = { profesorId: number; nombre: string };

export function CamposLgac({
  integrantes,
  valores,
  campo,
}: {
  integrantes: IntegranteLgac[];
  valores: { nombre: string; descripcion: string; profesorIds: string[] };
  campo?: "nombre" | "descripcion" | "profesorIds";
}) {
  const marcados = new Set(valores.profesorIds);

  return (
    <div className="flex flex-col gap-4">
      <label className={claseEtiqueta}>
        Nombre
        <input name="nombre" required maxLength={200} defaultValue={valores.nombre}
          aria-invalid={campo === "nombre"} className={claseCampo(campo === "nombre")} />
      </label>
      <label className={claseEtiqueta}>
        Descripción (opcional)
        <textarea name="descripcion" maxLength={400} rows={3} defaultValue={valores.descripcion}
          aria-invalid={campo === "descripcion"} className={claseCampo(campo === "descripcion")} />
      </label>
      <fieldset className="flex flex-col gap-2">
        <legend className={claseEtiqueta}>Integrantes de la línea</legend>
        {integrantes.map((i) => (
          <label key={i.profesorId} className="flex items-center gap-2 text-sm text-texto">
            <input type="checkbox" name="profesorIds" value={i.profesorId}
              defaultChecked={marcados.has(String(i.profesorId))} />
            {i.nombre}
          </label>
        ))}
      </fieldset>
    </div>
  );
}

/** D-214: el alta de una LGAC se abre en un modal desde el detalle del cuerpo. */
export function RegistrarLgac({
  cuerpoId,
  integrantes,
}: {
  cuerpoId: number;
  integrantes: IntegranteLgac[];
}) {
  return (
    <ModalAlta
      titulo="Registrar LGAC"
      textoBoton="Registrar LGAC"
      descripcion="La línea pertenece a este cuerpo y se vincula a sus integrantes."
      accion={registrarLgac}
    >
      {({ estado, valor }) => {
        const marcados = estado.valores?.profesorIds;
        const profesorIds = Array.isArray(marcados) ? marcados : marcados ? [marcados] : [];
        return (
          <>
            <input type="hidden" name="cuerpoId" value={cuerpoId} />
            <CamposLgac
              integrantes={integrantes}
              campo={estado.campo as EstadoLgac["campo"]}
              valores={{ nombre: valor("nombre"), descripcion: valor("descripcion"), profesorIds }}
            />
          </>
        );
      }}
    </ModalAlta>
  );
}
