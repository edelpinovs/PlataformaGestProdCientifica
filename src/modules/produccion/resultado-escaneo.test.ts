import { describe, expect, it } from "vitest";
import { resumenVacio } from "./lotes";
import { presentarResultadoEscaneo } from "./resultado-escaneo";

function datos(guardadas: number, errores: string[] = []) {
  return { version: 1, profesoresIds: [1], indice: 1,
    resumen: { ...resumenVacio(), publicacionesEncontradas: guardadas, publicacionesGuardadas: guardadas, errores } };
}

describe("Presentación segura del resultado del escaneo", () => {
  it("muestra resultados parciales aunque el trabajo persistido sea FALLIDO", () => {
    const resultado = presentarResultadoEscaneo("FALLIDO", datos(2, ["Scopus (Prof. 1): NO_API_KEY"]));
    expect(resultado?.tipo).toBe("aviso");
    expect(resultado?.mensaje).toContain("Guardadas o actualizadas: 2");
    expect(resultado?.incidencias).toEqual(["Scopus: falta configurar la clave de acceso en el servidor."]);
  });
  it("distingue un fallo total de una consulta sin coincidencias", () => {
    expect(presentarResultadoEscaneo("FALLIDO", datos(0, ["HTTP_503"]))?.tipo).toBe("error");
    expect(presentarResultadoEscaneo("COMPLETADO", datos(0))?.mensaje).toContain("No se encontraron publicaciones");
    expect(presentarResultadoEscaneo("COMPLETADO", datos(3))?.tipo).toBe("exito");
  });
  it("no revela mensajes arbitrarios ni datos de profesores", () => {
    const resultado = presentarResultadoEscaneo("FALLIDO", datos(1, ["Scopus (Prof. 1): secreto", "Persistencia: contraseña"]));
    expect(JSON.stringify(resultado)).not.toMatch(/secreto|contraseña|Prof\. 1/);
  });
  it("tolera trabajos antiguos y no anuncia resultados mientras están pendientes", () => {
    expect(presentarResultadoEscaneo("FALLIDO", null)?.tipo).toBe("error");
    expect(presentarResultadoEscaneo("EN_PROCESO", datos(1))).toBeNull();
  });

  it("distingue rechazos previos de autorías nuevas sin exponerlas como candidatas", () => {
    const trabajo = datos(0);
    trabajo.resumen = { ...trabajo.resumen, publicacionesEncontradas: 2, autoriasRechazadasOmitidas: 2 } as typeof trabajo.resumen;
    const resultado = presentarResultadoEscaneo("COMPLETADO", trabajo);
    expect(resultado?.mensaje).toContain("Autorías omitidas por rechazo previo: 2");
    expect(resultado?.mensaje).toContain("Autorías nuevas: 0");
    expect(resultado?.mensaje).toContain("Guardadas o actualizadas: 0");
  });

  it("muestra una sola línea por fuente con el motivo de su incidencia", () => {
    const trabajo = datos(3, ["Scopus (Prof. 1): NO_API_KEY"]);
    trabajo.resumen = { ...trabajo.resumen, consultasFuentes: [
      { profesorId: 1, fuente: "ORCID", estado: "SIN_RESULTADOS", cantidad: 0 },
      { profesorId: 1, fuente: "OPENALEX", estado: "NO_SELECCIONADA", cantidad: 0 },
      { profesorId: 1, fuente: "SCOPUS", estado: "INCIDENCIA", cantidad: 0 },
      { profesorId: 1, fuente: "CROSSREF", estado: "COMPLETADA", cantidad: 3 },
      { profesorId: 1, fuente: "GOOGLE_SCHOLAR", estado: "NO_SELECCIONADA", cantidad: 0 },
    ] } as typeof trabajo.resumen;
    const resultado = presentarResultadoEscaneo("FALLIDO", trabajo);
    expect(resultado?.fuentes).toEqual([
      { fuente: "ORCID", estado: "sin resultados" },
      { fuente: "OpenAlex", estado: "no seleccionada" },
      { fuente: "Scopus", estado: "falló", detalle: "falta configurar la clave de acceso en el servidor." },
      { fuente: "Crossref", estado: "consultada", obras: 3 },
      { fuente: "Google Scholar", estado: "no seleccionada" },
    ]);
    expect(resultado?.incidencias).toEqual([]);
  });

  it("une los motivos distintos de una misma fuente sin repetirlos y deja al final quién no tiene identificador", () => {
    const trabajo = datos(0, ["Scopus (Prof. 1): HTTP_429", "Scopus (Prof. 2): FALTA_IDENTIFICADOR", "Scopus (Prof. 3): HTTP_429", "Scopus (Prof. 4): NO_API_KEY"]);
    trabajo.resumen = { ...trabajo.resumen, consultasFuentes: [1, 2, 3, 4].map((profesorId) => ({ profesorId, fuente: "SCOPUS" as const, estado: "INCIDENCIA" as const, cantidad: 0 })) };
    const scopus = presentarResultadoEscaneo("FALLIDO", trabajo)?.fuentes.find((linea) => linea.fuente === "Scopus");
    expect(scopus).toEqual({ fuente: "Scopus", estado: "falló",
      detalle: "se alcanzó el límite del proveedor. Reintenta más tarde. · falta configurar la clave de acceso en el servidor. · 1 profesor no tiene identificador para esta fuente." });
  });

  // Falta de identificador del profesor: no es una falla de la fuente.
  const sinOrcid = (consultasFuentes: { profesorId: number; fuente: "ORCID" | "OPENALEX" | "SCOPUS"; estado: "SIN_IDENTIFICADOR" | "INCIDENCIA" | "COMPLETADA"; cantidad: number }[], errores: string[] = []) => {
    const trabajo = datos(2, errores);
    trabajo.resumen = { ...trabajo.resumen, consultasFuentes };
    return trabajo;
  };

  it("una fuente sin identificador sale neutra, con qué hacer, y la búsqueda no cuenta como incidencia", () => {
    const resultado = presentarResultadoEscaneo("COMPLETADO", sinOrcid([
      { profesorId: 1, fuente: "ORCID", estado: "SIN_IDENTIFICADOR", cantidad: 0 },
      { profesorId: 1, fuente: "SCOPUS", estado: "COMPLETADA", cantidad: 2 },
    ]));
    expect(resultado?.tipo).toBe("exito");
    expect(resultado?.mensaje).toMatch(/^Escaneo finalizado./);
    expect(resultado?.fuentes.find((f) => f.fuente === "ORCID")).toEqual({ fuente: "ORCID", estado: "sin identificador",
      detalle: "falta el identificador del profesor para esta fuente. Regístralo en Profesores para consultarla." });
    expect(resultado?.incidencias).toEqual([]);
  });

  it("con varios profesores, la fuente consultada cuenta cuántos no tienen identificador", () => {
    const resultado = presentarResultadoEscaneo("COMPLETADO", sinOrcid([
      { profesorId: 1, fuente: "ORCID", estado: "COMPLETADA", cantidad: 4 },
      { profesorId: 2, fuente: "ORCID", estado: "SIN_IDENTIFICADOR", cantidad: 0 },
      { profesorId: 3, fuente: "ORCID", estado: "SIN_IDENTIFICADOR", cantidad: 0 },
    ]));
    expect(resultado?.fuentes.find((f) => f.fuente === "ORCID")).toEqual({ fuente: "ORCID", estado: "consultada", obras: 4,
      detalle: "2 profesores no tienen identificador para esta fuente." });
  });

  it("una búsqueda antigua que solo careció de identificador ya no se muestra como fallida", () => {
    const resultado = presentarResultadoEscaneo("FALLIDO", sinOrcid([
      { profesorId: 1, fuente: "ORCID", estado: "INCIDENCIA", cantidad: 0 },
      { profesorId: 1, fuente: "SCOPUS", estado: "COMPLETADA", cantidad: 2 },
    ], ["ORCID (Prof. 1): FALTA_IDENTIFICADOR"]));
    expect(resultado?.tipo).toBe("exito");
    expect(resultado?.fuentes.find((f) => f.fuente === "ORCID")?.estado).toBe("sin identificador");
    expect(resultado?.incidencias).toEqual([]);
  });

  it("indica las autorías nuevas y el profesor cuando la búsqueda fue de uno solo", () => {
    const uno = datos(3);
    uno.resumen = { ...uno.resumen, autoriasCreadas: 3 };
    expect(presentarResultadoEscaneo("COMPLETADO", uno)).toMatchObject({ autoriasNuevas: 3, profesorUnico: 1 });
    expect(presentarResultadoEscaneo("COMPLETADO", { ...datos(0), profesoresIds: [1, 2], indice: 2 })).toMatchObject({ autoriasNuevas: 0, profesorUnico: undefined });
    expect(presentarResultadoEscaneo("FALLIDO", null)).toMatchObject({ autoriasNuevas: 0, profesorUnico: undefined });
  });

  it("revisión del #417: si no se consultó ninguna fuente no dice «Escaneo finalizado»", () => {
    const resultado = presentarResultadoEscaneo("COMPLETADO", sinOrcid([
      { profesorId: 1, fuente: "ORCID", estado: "SIN_IDENTIFICADOR", cantidad: 0 },
      { profesorId: 1, fuente: "OPENALEX", estado: "SIN_IDENTIFICADOR", cantidad: 0 },
    ]));
    expect(resultado?.tipo).toBe("aviso");
    expect(resultado?.mensaje).toBe("No se consultó ninguna fuente: faltan los identificadores de las fuentes elegidas. Regístralos en Profesores y vuelve a buscar.");
    // Basta con que una fuente se consultara para que sí haya un resultado.
    expect(presentarResultadoEscaneo("COMPLETADO", sinOrcid([
      { profesorId: 1, fuente: "ORCID", estado: "SIN_IDENTIFICADOR", cantidad: 0 },
      { profesorId: 1, fuente: "SCOPUS", estado: "COMPLETADA", cantidad: 2 },
    ]))?.mensaje).toMatch(/^Escaneo finalizado./);
  });

  it("revisión del #397: avisa cuántas obras recibidas no se pudieron leer", () => {
    const una = datos(2); una.resumen = { ...una.resumen, obrasIlegibles: 1 };
    expect(presentarResultadoEscaneo("COMPLETADO", una)?.mensaje).toContain("1 obra recibida no se pudo leer y se omitió.");
    const varias = datos(2); varias.resumen = { ...varias.resumen, obrasIlegibles: 3 };
    expect(presentarResultadoEscaneo("COMPLETADO", varias)?.mensaje).toContain("3 obras recibidas no se pudieron leer y se omitieron.");
    expect(presentarResultadoEscaneo("COMPLETADO", datos(2))?.mensaje).not.toContain("no se pudo leer");
  });

  it("#279: explica una búsqueda cancelada y conserva lo guardado", () => {
    const resultado = presentarResultadoEscaneo("CANCELADO", datos(2));
    expect(resultado?.tipo).toBe("aviso");
    expect(resultado?.mensaje).toContain("La búsqueda se canceló antes de terminar; se conserva lo guardado hasta ese momento.");
    expect(resultado?.mensaje).toContain("Guardadas o actualizadas: 2");
    expect(resultado?.mensaje).not.toContain("No se encontraron publicaciones");
    expect(presentarResultadoEscaneo("CANCELADO", null)?.mensaje).toBe("La búsqueda se canceló antes de terminar.");
  });
});
