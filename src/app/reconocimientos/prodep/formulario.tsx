"use client";

import { ModalAlta } from "@/components/modal-alta";
import { registrarReconocimientoProdepEnModal } from "./actions";
import { FormularioProdepCampos, type ProfesorProdep } from "./formulario-campos";

// D-214 (issue 457): el alta de PRODEP se abre en ModalAlta, como SNII (PR 454).
export function FormularioProdep({ profesores }: { profesores: ProfesorProdep[] }) {
  return (
    <ModalAlta
      titulo="Registrar reconocimiento PRODEP"
      textoBoton="Registrar reconocimiento"
      descripcion="Solo se admiten profesores con contratación de Tiempo Completo. Los campos marcados con * son obligatorios."
      accion={registrarReconocimientoProdepEnModal}
    >
      {({ estado, valor, marcarCambios }) => (
        <FormularioProdepCampos
          profesores={profesores}
          estado={{ campo: estado.campo }}
          valores={{
            profesorId: valor("profesorId"),
            tipoSolicitud: valor("tipoSolicitud"),
            resultado: valor("resultado"),
            fechaInicio: valor("fechaInicio"),
            fechaFin: valor("fechaFin"),
          }}
          marcarCambiosProfesor={marcarCambios}
        />
      )}
    </ModalAlta>
  );
}
