import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

// Issue 484: las acciones de fila usan lápiz y papelera con aria-label y title (D-233).
// Datos inventados; las acciones y los formularios son dobles.
vi.mock("./actions", () => ({ editarCuerpo: vi.fn(), eliminarCuerpo: vi.fn() }));
vi.mock("./formulario", () => ({ CamposCuerpo: () => null }));
vi.mock("./[id]/actions", () => ({
  cambiarIntegrante: vi.fn(),
  quitarIntegrante: vi.fn(),
  editarLgac: vi.fn(),
  eliminarLgac: vi.fn(),
}));
vi.mock("./[id]/formulario", () => ({ OpcionesProfesor: () => null }));
vi.mock("./[id]/formulario-lgac", () => ({ CamposLgac: () => null }));

const { FilaCuerpo } = await import("./fila");
const { FilaIntegrante } = await import("./[id]/fila");
const { FilaLgac } = await import("./[id]/fila-lgac");

const cuerpo = {
  id: 1,
  clave: "CA-01",
  nombre: "Cuerpo de prueba",
  nivel: "EN_FORMACION" as const,
  areaProdep: "Ciencias",
  disciplina: "Computación",
  departamentoId: 1,
  anioRegistro: 2020,
  anioVencimiento: 2026,
  departamento: { nombre: "Departamento de prueba", nomenclatura: "DP" },
  lider: null,
  _count: { integrantes: 0, lgacs: 0 },
};

describe("acciones de fila de Cuerpos académicos con icono (issue 484)", () => {
  beforeEach(() => vi.stubGlobal("React", React));

  it("el listado muestra lápiz y papelera con aria-label y title", () => {
    const html = renderToStaticMarkup(
      <table><tbody><FilaCuerpo cuerpo={cuerpo} departamentos={[]} /></tbody></table>,
    );
    expect(html).toContain('aria-label="Editar Cuerpo de prueba" title="Editar"');
    expect(html).toContain('aria-label="Eliminar Cuerpo de prueba" title="Eliminar"');
    expect(html.match(/<svg/g)).toHaveLength(2);
    expect(html).not.toMatch(/>Editar<|>Eliminar</);
  });

  it("el integrante muestra lápiz y papelera; la papelera se llama Quitar", () => {
    const html = renderToStaticMarkup(
      <table><tbody>
        <FilaIntegrante
          cuerpoId={1}
          esLider={false}
          candidatos={[]}
          integrante={{ profesorId: 2, nombre: "Ana Prueba", codigo: "DEMO01", prodepActivo: true }}
        />
      </tbody></table>,
    );
    expect(html).toContain('aria-label="Editar integrante Ana Prueba" title="Editar"');
    expect(html).toContain('aria-label="Quitar integrante Ana Prueba" title="Quitar"');
    expect(html.match(/<svg/g)).toHaveLength(2);
    expect(html).not.toMatch(/>Editar<|>Eliminar<|>Quitar</);
  });

  it("la LGAC muestra lápiz y papelera con aria-label y title", () => {
    const html = renderToStaticMarkup(
      <table><tbody>
        <FilaLgac
          cuerpoId={1}
          integrantes={[]}
          lgac={{ id: 3, nombre: "Línea de prueba", descripcion: null, profesores: [] }}
        />
      </tbody></table>,
    );
    expect(html).toContain('aria-label="Editar Línea de prueba" title="Editar"');
    expect(html).toContain('aria-label="Eliminar Línea de prueba" title="Eliminar"');
    expect(html.match(/<svg/g)).toHaveLength(2);
    expect(html).not.toMatch(/>Editar<|>Eliminar</);
  });
});
