"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import {
  Aviso,
  claseAccionIcono,
  claseBoton,
  claseBotonPeligro,
  claseBotonSecundario,
  claseTabla,
  Icono,
  ICONOS,
} from "@/components/ui";
import { ETIQUETA_NIVEL, type NivelConsolidacion } from "@/modules/cuerpos-academicos/cuerpo";
import { nombreProfesor } from "@/modules/cuerpos-academicos/integrantes";
import { editarCuerpo, eliminarCuerpo, type EstadoFila, type ValoresCuerpo } from "./actions";
import { CamposCuerpo } from "./formulario";

type Departamento = { id: number; nombre: string; nomenclatura: string };

export type CuerpoFila = {
  id: number;
  clave: string;
  nombre: string;
  nivel: NivelConsolidacion;
  areaProdep: string;
  disciplina: string;
  departamentoId: number;
  anioRegistro: number;
  anioVencimiento: number;
  departamento: { nombre: string; nomenclatura: string };
  lider: { nombres: string; apellidos: string; codigo: string } | null;
  _count: { integrantes: number; lgacs: number };
};

const COLUMNAS = 9;

export function FilaCuerpo({ cuerpo, departamentos }: { cuerpo: CuerpoFila; departamentos: Departamento[] }) {
  const [modo, setModo] = useState<"ver" | "editar" | "eliminar">("ver");
  const cerrar = () => setModo("ver");

  if (modo === "editar") return <EdicionCuerpo cuerpo={cuerpo} departamentos={departamentos} cerrar={cerrar} />;
  if (modo === "eliminar") return <ConfirmarEliminacion cuerpo={cuerpo} cerrar={cerrar} />;

  const integrantes = cuerpo._count.integrantes === 0 ? "Asignar integrantes" : `${cuerpo._count.integrantes} integrantes`;
  const lider = cuerpo.lider ? nombreProfesor(cuerpo.lider) : "Sin líder";
  const lgacs = cuerpo._count.lgacs === 0 ? "Sin LGAC" : `${cuerpo._count.lgacs} LGAC`;

  return (
    <tr className={claseTabla.fila}>
      <td className={`${claseTabla.celda} font-mono`}>{cuerpo.clave}</td>
      <td className={claseTabla.celda}>
        <Link href={`/cuerpos-academicos/${cuerpo.id}`} className="font-medium text-marca">{cuerpo.nombre}</Link>
        <div className="mt-2 flex flex-col gap-1 text-xs text-texto-3 sm:hidden">
          <span>{ETIQUETA_NIVEL[cuerpo.nivel]} · {cuerpo.anioRegistro}–{cuerpo.anioVencimiento}</span>
          <span>{cuerpo.departamento.nombre} ({cuerpo.departamento.nomenclatura})</span>
          <span>{integrantes} · {lider}</span>
          <span>{lgacs}</span>
        </div>
      </td>
      <td className={`${claseTabla.celda} hidden sm:table-cell`}>{ETIQUETA_NIVEL[cuerpo.nivel]}</td>
      <td className={`${claseTabla.celda} hidden sm:table-cell`}>
        {cuerpo.departamento.nombre}{" "}
        <span className="font-mono text-texto-3">({cuerpo.departamento.nomenclatura})</span>
      </td>
      <td className={`${claseTabla.celda} hidden whitespace-nowrap sm:table-cell`}>
        {cuerpo.anioRegistro}–{cuerpo.anioVencimiento}
      </td>
      <td className={`${claseTabla.celda} hidden sm:table-cell`}>
        <Link href={`/cuerpos-academicos/${cuerpo.id}`} className="font-medium text-marca">
          {cuerpo._count.integrantes === 0 ? "Asignar" : `${cuerpo._count.integrantes}`}
        </Link>
      </td>
      <td className={`${claseTabla.celda} hidden sm:table-cell`}>
        {cuerpo.lider ? (
          nombreProfesor(cuerpo.lider)
        ) : (
          <Link href={`/cuerpos-academicos/${cuerpo.id}`} className="font-medium text-marca">Designar</Link>
        )}
      </td>
      <td className={`${claseTabla.celda} hidden sm:table-cell`}>
        <Link href={`/cuerpos-academicos/${cuerpo.id}`} className="font-medium text-marca">
          {cuerpo._count.lgacs === 0 ? "Registrar" : `${cuerpo._count.lgacs}`}
        </Link>
      </td>
      <td className={`${claseTabla.celda} pr-0 text-right`}>
        <div className="flex justify-end gap-1">
          <button type="button" onClick={() => setModo("editar")} className={claseAccionIcono()}
            aria-label={`Editar ${cuerpo.nombre}`} title="Editar">
            <Icono d={ICONOS.editar} />
          </button>
          <button type="button" onClick={() => setModo("eliminar")} className={claseAccionIcono(true)}
            aria-label={`Eliminar ${cuerpo.nombre}`} title="Eliminar">
            <Icono d={ICONOS.eliminar} />
          </button>
        </div>
      </td>
    </tr>
  );
}

function valoresDe(cuerpo: CuerpoFila): ValoresCuerpo {
  return {
    clave: cuerpo.clave,
    nombre: cuerpo.nombre,
    nivel: cuerpo.nivel,
    areaProdep: cuerpo.areaProdep,
    disciplina: cuerpo.disciplina,
    departamentoId: String(cuerpo.departamentoId),
    anioRegistro: String(cuerpo.anioRegistro),
    anioVencimiento: String(cuerpo.anioVencimiento),
  };
}

function EdicionCuerpo({
  cuerpo,
  departamentos,
  cerrar,
}: {
  cuerpo: CuerpoFila;
  departamentos: Departamento[];
  cerrar: () => void;
}) {
  const [estado, editar, guardando] = useActionState<EstadoFila, FormData>(editarCuerpo, {});
  const valores = estado.valores ?? valoresDe(cuerpo);

  return (
    <tr className={claseTabla.fila}>
      <td colSpan={COLUMNAS} className="py-3">
        <form action={editar} className="flex flex-col gap-3 rounded-xl bg-superficie-alt p-4">
          <input type="hidden" name="id" value={cuerpo.id} />
          <CamposCuerpo valores={valores} campo={estado.campo} departamentos={departamentos} />
          <div className="flex gap-2">
            <button type="submit" disabled={guardando} className={claseBoton}>
              {guardando ? "Guardando…" : "Guardar"}
            </button>
            <button type="button" onClick={cerrar} className={claseBotonSecundario}>Cancelar</button>
          </div>
          {estado.error && <Aviso tipo="error">{estado.error}</Aviso>}
        </form>
      </td>
    </tr>
  );
}

function ConfirmarEliminacion({ cuerpo, cerrar }: { cuerpo: CuerpoFila; cerrar: () => void }) {
  const [estado, eliminar, eliminando] = useActionState<EstadoFila, FormData>(eliminarCuerpo, {});

  return (
    <tr className={claseTabla.fila}>
      <td colSpan={COLUMNAS} className="py-3">
        <form action={eliminar} className="flex flex-col gap-3 rounded-xl bg-peligro-suave p-4">
          <input type="hidden" name="id" value={cuerpo.id} />
          {estado.error ? (
            <Aviso tipo="error">{estado.error}</Aviso>
          ) : (
            <p className="text-sm text-texto">
              ¿Eliminar el cuerpo académico <strong>«{cuerpo.nombre}»</strong> ({cuerpo.clave})? Esta acción no se puede deshacer.
            </p>
          )}
          <div className="flex gap-2">
            {!estado.error && (
              <button type="submit" disabled={eliminando} className={claseBotonPeligro}>
                {eliminando ? "Eliminando…" : "Eliminar"}
              </button>
            )}
            <button type="button" onClick={cerrar} className={claseBotonSecundario} autoFocus>
              {estado.error ? "Cerrar" : "Cancelar"}
            </button>
          </div>
        </form>
      </td>
    </tr>
  );
}
