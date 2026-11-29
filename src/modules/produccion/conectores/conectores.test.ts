import { afterEach, describe, expect, it, vi } from "vitest";
import { consultarIndiceH, consultarScopus, mapearEntradaScopus, mapearTipoScopus, textoScopus } from "./scopus";
import { consultarOpenAlex, mapearObraOpenAlex, mapearTipoOpenAlex } from "./openalex";
import { consultarOrcid, mapearObraOrcid, mapearTipoOrcid } from "./orcid";
import { enriquecerLoteConCrossref, requiereEnriquecimientoAutores } from "./crossref";
import type { PublicacionCandidata } from "../tipos";
import { ejecutarEscaneo } from "../escaneo";

// Solo para el #396: un DOI marcado simula una entrada cuya lectura lanza una excepción.
const DOI_QUE_ROMPE = "10.0000/entrada.ilegible";
vi.mock("../normalizacion", async (original) => {
  const real = await original<typeof import("../normalizacion")>();
  return { ...real, limpiarDoi: (doi?: string | null) => {
    if (doi === DOI_QUE_ROMPE) throw new TypeError("forma inesperada");
    return real.limpiarDoi(doi);
  } };
});

function respuestaJson(cuerpo: unknown) {
  return new Response(JSON.stringify(cuerpo), { status: 200, headers: { "content-type": "application/json" } });
}

describe("conectores de fuentes externas (RF-020)", () => {
  afterEach(() => vi.unstubAllGlobals());

  describe("conector Scopus", () => {
    it("mapea tipos de documento de Scopus adecuadamente", () => {
      expect(mapearTipoScopus("Article")).toBe("ARTICULO");
      expect(mapearTipoScopus("Review")).toBe("ARTICULO");
      expect(mapearTipoScopus("Conference Paper")).toBe("MEMORIA_CONGRESO");
      expect(mapearTipoScopus("Book Chapter")).toBe("CAPITULO");
      expect(mapearTipoScopus("Book")).toBe("LIBRO");
      expect(mapearTipoScopus("Undefined")).toBe("OTRO");
    });

    it("transforma una entrada típica de Scopus a PublicacionCandidata", () => {
      const entradaScopus = {
        "dc:title": "Deep learning models for anomaly detection in smart grid sensors",
        "prism:doi": "10.1016/j.eswa.2023.120000",
        "subtypeDescription": "Article",
        "dc:creator": "Morales, R.",
        "author": [
          { "authname": "Morales, R." },
          { "authname": "Avila-George, H." },
        ],
        "prism:publicationName": "Expert Systems with Applications",
        "prism:coverDate": "2023-11-15",
        "prism:volume": "230",
        "prism:pageRange": "120000",
        "prism:issn": "0957-4174",
        "citedby-count": "24",
      };

      const resultado = mapearEntradaScopus(entradaScopus, 10);
      expect(resultado).not.toBeNull();
      expect(resultado?.titulo).toBe("Deep learning models for anomaly detection in smart grid sensors");
      expect(resultado?.doi).toBe("10.1016/j.eswa.2023.120000");
      expect(resultado?.tipo).toBe("ARTICULO");
      expect(resultado?.autoresTexto).toBe("Morales, R.; Avila-George, H.");
      expect(resultado?.revistaEditorial).toBe("Expert Systems with Applications");
      expect(resultado?.anio).toBe(2023);
      expect(resultado?.citas).toBe(24);
      expect(resultado?.fuente).toBe("SCOPUS");
      expect(resultado?.profesorId).toBe(10);
    });

    it("descarta entradas sin título", () => {
      expect(mapearEntradaScopus({}, 1)).toBeNull();
    });

    // #396: Scopus manda el ISBN de libros y memorias como lista de objetos; antes lanzaba TypeError.
    const libroConIsbnEnLista = {
      "dc:title": "Libro ficticio de prueba",
      "subtypeDescription": "Book",
      "dc:creator": "Persona Ficticia",
      "prism:coverDate": "2024-03-01",
      "prism:isbn": [{ "@_fa": "true", "$": "978-0-000-00000-2" }, { "@_fa": "true", "$": "9780000000019" }],
      "prism:volume": 7,
      "citedby-count": "3",
    };

    it("lee un libro con el ISBN en lista sin fallar y guarda el primer ISBN", () => {
      const resultado = mapearEntradaScopus(libroConIsbnEnLista, 4);
      expect(resultado?.titulo).toBe("Libro ficticio de prueba");
      expect(resultado?.tipo).toBe("LIBRO");
      expect(resultado?.isbnIssn).toBe("9780000000002");
      expect(resultado?.volumen).toBe("7");
      expect(resultado?.citas).toBe(3);
      expect(resultado?.anio).toBe(2024);
    });

    it("con ISSN e ISBN, un libro guarda el ISBN y un artículo el ISSN", () => {
      const ambos = { "prism:issn": "1234-5678", "prism:isbn": [{ "$": "978-0-000-00000-2" }], "dc:title": "Obra ficticia" };
      expect(mapearEntradaScopus({ ...ambos, subtypeDescription: "Book" }, 1)?.isbnIssn).toBe("9780000000002");
      expect(mapearEntradaScopus({ ...ambos, subtypeDescription: "Book Chapter" }, 1)?.isbnIssn).toBe("9780000000002");
      expect(mapearEntradaScopus({ ...ambos, subtypeDescription: "Article" }, 1)?.isbnIssn).toBe("12345678");
    });

    it("textoScopus acepta texto, número, objeto con «$» y listas, y deja vacío lo demás", () => {
      expect(textoScopus("  Revista   ficticia ")).toBe("Revista ficticia");
      expect(textoScopus(12)).toBe("12");
      expect(textoScopus({ "$": "0957-4174" })).toBe("0957-4174");
      expect(textoScopus([{ "$": "" }, { "$": "1234-5678" }])).toBe("1234-5678");
      expect(textoScopus({ otro: "x" })).toBe("");
      expect(textoScopus(null)).toBe("");
      expect(textoScopus(undefined)).toBe("");
      expect(textoScopus(Number.NaN)).toBe("");
    });

    it("una entrada ilegible se omite y la fuente conserva las demás", async () => {
      const entradaQueFalla = { "dc:title": "Obra ficticia ilegible", "prism:doi": DOI_QUE_ROMPE };
      vi.stubGlobal("fetch", vi.fn(async () => respuestaJson({
        "search-results": {
          "opensearch:totalResults": "3",
          entry: [{ "dc:title": "Obra ficticia A" }, entradaQueFalla, libroConIsbnEnLista],
        },
      })));
      const r = await consultarScopus({ id: 1, scopusId: "57200000000" }, 2024, "clave-ficticia");
      expect(r.error).toBeUndefined();
      expect(r.publicaciones.map((p) => p.titulo)).toEqual(["Obra ficticia A", "Libro ficticio de prueba"]);
      expect(r.omitidas).toBe(1);
    });

    it("3b. Scopus: un profesor con 150 obras devuelve las 150 paginadas", async () => {
      const fetchFalso = vi.fn(async (url: string) => {
        const inicio = Number(new URL(url).searchParams.get("start") ?? 0);
        const cantidad = Number(new URL(url).searchParams.get("count"));
        if (cantidad > 25) return new Response(null, { status: 400 });
        const n = Math.max(0, Math.min(cantidad, 150 - inicio));
        return respuestaJson({
          "search-results": {
            "opensearch:totalResults": "150",
            entry: Array.from({ length: n }, (_, i) => ({ "dc:title": `Obra ${inicio + i}` })),
          },
        });
      });
      vi.stubGlobal("fetch", fetchFalso);
      const r = await consultarScopus({ id: 1, scopusId: "57200000000" }, undefined, "clave-ficticia");
      expect(r.publicaciones).toHaveLength(150);
      expect(r.error).toBeUndefined();
      expect(fetchFalso).toHaveBeenCalledTimes(6);
    });

    it("consulta el índice H de un autor en Scopus", async () => {
      const fetchFalso = vi.fn(async () =>
        respuestaJson({
          "author-retrieval-response": [
            {
              "@status": "found",
              "h-index": "18",
              "coredata": { "document-count": "45", "citation-count": "1150" },
            },
          ],
        }),
      );
      vi.stubGlobal("fetch", fetchFalso);

      const cache = new Map<string, number | null>();
      const r = await consultarIndiceH("57200000000", "clave-ficticia", cache);

      expect(r.indiceH).toBe(18);
      expect(fetchFalso).toHaveBeenCalledTimes(1);

      // Segunda llamada usa caché sin hacer fetch
      const r2 = await consultarIndiceH("57200000000", "clave-ficticia", cache);
      expect(r2.indiceH).toBe(18);
      expect(fetchFalso).toHaveBeenCalledTimes(1);
    });

    it("devuelve error NO_API_KEY si no hay clave configurada", async () => {
      const r = await consultarIndiceH("57200000000", "");
      expect(r.error).toBe("NO_API_KEY");
      expect(r.indiceH).toBeNull();
    });
  });

  describe("conector OpenAlex", () => {
    it("mapea tipos de OpenAlex adecuadamente", () => {
      expect(mapearTipoOpenAlex("article", "journal")).toBe("ARTICULO");
      expect(mapearTipoOpenAlex("proceedings", "conference")).toBe("MEMORIA_CONGRESO");
      expect(mapearTipoOpenAlex("book", "book series")).toBe("LIBRO");
      expect(mapearTipoOpenAlex("book-chapter", "book")).toBe("CAPITULO");
    });

    it("transforma una obra de OpenAlex a PublicacionCandidata", () => {
      const obraOA = {
        "title": "A survey on federated learning: <i>architectures and security</i>",
        "doi": "https://doi.org/10.1109/ACCESS.2022.3150000",
        "type": "article",
        "publication_year": 2022,
        "publication_date": "2022-03-01",
        "cited_by_count": 58,
        "primary_location": {
          "source": {
            "display_name": "IEEE Access",
            "issn_l": "2169-3536",
            "type": "journal",
          },
          "landing_page_url": "https://ieeexplore.ieee.org/document/9700000",
        },
        "authorships": [
          { "author": { "display_name": "Himer Avila-George" } },
          { "author": { "display_name": "Juan Perez" } },
        ],
      };

      const resultado = mapearObraOpenAlex(obraOA, 5);
      expect(resultado).not.toBeNull();
      // Elimina etiquetas HTML como <i></i>
      expect(resultado?.titulo).toBe("A survey on federated learning: architectures and security");
      expect(resultado?.doi).toBe("10.1109/access.2022.3150000");
      expect(resultado?.tipo).toBe("ARTICULO");
      expect(resultado?.autoresTexto).toBe("Himer Avila-George; Juan Perez");
      expect(resultado?.revistaEditorial).toBe("IEEE Access");
      expect(resultado?.anio).toBe(2022);
      expect(resultado?.citas).toBe(58);
      expect(resultado?.fuente).toBe("OPENALEX");
    });

    it("3a. OpenAlex: un profesor con 150 obras devuelve las 150 con cursor", async () => {
      const obras = (desde: number, n: number) =>
        Array.from({ length: n }, (_, i) => ({ title: `Obra ${desde + i}`, publication_year: 2024 }));
      const fetchFalso = vi.fn(async (url: string) => {
        const pagina = new URL(url).searchParams.get("cursor") === "pag2" ? 2 : 1;
        return respuestaJson({
          meta: { count: 150, next_cursor: pagina === 1 ? "pag2" : null },
          results: pagina === 1 ? obras(0, 100) : obras(100, 50),
        });
      });
      vi.stubGlobal("fetch", fetchFalso);
      const r = await consultarOpenAlex({ id: 1, orcid: "0000-0001-2345-6789" });
      expect(r.publicaciones).toHaveLength(150);
    });

    it("revisión del #397: una obra ilegible se omite, se cuenta y no se pierde el resto", async () => {
      vi.stubGlobal("fetch", vi.fn(async () => respuestaJson({ meta: { next_cursor: null },
        results: [{ title: "Obra ficticia A" }, { title: "Obra ficticia ilegible", doi: DOI_QUE_ROMPE }, null, { title: "Obra ficticia B" }] })));
      const r = await consultarOpenAlex({ id: 1, orcid: "0000-0001-2345-6789" });
      expect(r.publicaciones.map((p) => p.titulo)).toEqual(["Obra ficticia A", "Obra ficticia B"]);
      expect(r.omitidas).toBe(1);
      expect(r.error).toBeUndefined();
    });
  });

  describe("conector ORCID", () => {
    it("mapea tipos de ORCID adecuadamente", () => {
      expect(mapearTipoOrcid("journal-article")).toBe("ARTICULO");
      expect(mapearTipoOrcid("conference-paper")).toBe("MEMORIA_CONGRESO");
      expect(mapearTipoOrcid("book-chapter")).toBe("CAPITULO");
      expect(mapearTipoOrcid("software")).toBe("REGISTRO_SOFTWARE");
    });

    it("transforma un resumen de obra de ORCID a PublicacionCandidata", () => {
      const group = {
        "external-ids": {
          "external-id": [
            {
              "external-id-type": "doi",
              "external-id-value": "10.3390/w18060703",
            },
          ],
        },
      };

      const summary = {
        "title": {
          "title": {
            "value": "Smart Water Management: IoT Systems and Machine Learning",
          },
        },
        "type": "journal-article",
        "publication-date": {
          "year": { "value": "2024" },
          "month": { "value": "06" },
          "day": { "value": "12" },
        },
        "journal-title": {
          "value": "Water",
        },
        "url": {
          "value": "https://www.mdpi.com/2073-4441/18/6/703",
        },
      };

      const resultado = mapearObraOrcid(group, summary, 7, "Cervantes, José Antonio");
      expect(resultado).not.toBeNull();
      expect(resultado?.titulo).toBe("Smart Water Management: IoT Systems and Machine Learning");
      expect(resultado?.doi).toBe("10.3390/w18060703");
      expect(resultado?.tipo).toBe("ARTICULO");
      expect(resultado?.revistaEditorial).toBe("Water");
      expect(resultado?.anio).toBe(2024);
      expect(resultado?.autoresTexto).toBe("Cervantes, José Antonio");
      expect(resultado?.fuente).toBe("ORCID");
    });

    it("no incluye obras sin año cuando se pide un año concreto", async () => {
      const resumen = (titulo: string, anio?: string) => ({
        title: { title: { value: titulo } },
        type: "journal-article",
        "publication-date": anio ? { year: { value: anio } } : null,
      });
      vi.stubGlobal(
        "fetch",
        vi.fn(async () =>
          respuestaJson({
            group: [
              { "work-summary": [resumen("Obra de 2024", "2024")] },
              { "work-summary": [resumen("Obra sin fecha")] },
            ],
          }),
        ),
      );
      const r = await consultarOrcid({ id: 1, orcid: "0000-0001-2345-6789" }, 2024);
      expect(r.publicaciones.map((p) => p.titulo)).toEqual(["Obra de 2024"]);
    });

    it("revisión del #397: una obra cuyas representaciones no se leen se cuenta; si otra representación sirve, no", async () => {
      const resumen = (titulo: string, doi?: string) => ({ title: { title: { value: titulo } }, type: "journal-article",
        ...(doi ? { "external-ids": { "external-id": [{ "external-id-type": "doi", "external-id-value": doi }] } } : {}) });
      vi.stubGlobal("fetch", vi.fn(async () => respuestaJson({ group: [
        { "work-summary": [resumen("Obra ficticia A")] },
        { "work-summary": [resumen("Obra ficticia ilegible", DOI_QUE_ROMPE)] },
        { "work-summary": [resumen("Representación ilegible", DOI_QUE_ROMPE), resumen("Obra ficticia B")] },
      ] })));
      const r = await consultarOrcid({ id: 1, orcid: "0000-0001-2345-6789" });
      expect(r.publicaciones.map((p) => p.titulo)).toEqual(["Obra ficticia A", "Obra ficticia B"]);
      expect(r.omitidas).toBe(1);
    });
  });

  describe("conector Crossref · enriquecimiento de autores (RF-020)", () => {
    it("detecta que una publicación de Scopus con un solo autor requiere enriquecimiento", () => {
      const pub: PublicacionCandidata = {
        tipo: "ARTICULO",
        titulo: "Test",
        doi: "10.1000/1",
        autoresTexto: "Pérez, J.",
        fuente: "SCOPUS",
        profesorId: 1,
      };
      expect(requiereEnriquecimientoAutores(pub)).toBe(true);
    });

    it("no requiere enriquecimiento si ya tiene múltiples autores", () => {
      const pub: PublicacionCandidata = {
        tipo: "ARTICULO",
        titulo: "Test",
        doi: "10.1000/1",
        autoresTexto: "Pérez, J.; Gómez, A.; López, C.",
        fuente: "SCOPUS",
        profesorId: 1,
      };
      expect(requiereEnriquecimientoAutores(pub)).toBe(false);
    });

    it("enriquece un lote mixto: solo completa las que tienen DOI y un autor", async () => {
      const fetchFalso = vi.fn(async () =>
        new Response(
          JSON.stringify({
            status: "ok",
            message: {
              author: [
                { family: "Ávila-George", given: "Himer" },
                { family: "Morales", given: "Roberto" },
                { family: "Sorcia-Vázquez", given: "Felipe" },
              ],
            },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      );
      vi.stubGlobal("fetch", fetchFalso);

      const lote: PublicacionCandidata[] = [
        // Scopus vista estándar: solo primer autor → necesita enriquecimiento
        { tipo: "ARTICULO", titulo: "Obra A", doi: "10.1016/j.eswa.2023.120000", autoresTexto: "Ávila-George, H.", fuente: "SCOPUS", profesorId: 1 },
        // OpenAlex ya con múltiples autores → no necesita enriquecimiento
        { tipo: "ARTICULO", titulo: "Obra B", doi: "10.1109/access.2022.1", autoresTexto: "Autor, A.; Autor, B.", fuente: "OPENALEX", profesorId: 1 },
        // Sin DOI → no se puede enriquecer
        { tipo: "ARTICULO", titulo: "Obra C", autoresTexto: "García, María.", fuente: "SCOPUS", profesorId: 1 },
      ];

      const enriquecidas = await enriquecerLoteConCrossref(lote);

      expect(enriquecidas).toBe(1);
      expect(lote[0].autoresTexto).toBe("Ávila-George, Himer; Morales, Roberto; Sorcia-Vázquez, Felipe");
      expect(lote[1].autoresTexto).toBe("Autor, A.; Autor, B."); // sin cambio
      expect(lote[2].autoresTexto).toBe("García, María.");       // sin cambio
    });
  });
});

// Revisión del #475: el escaneo por rango llama al conector una vez por año; ORCID recibe todas las obras del
// perfil en cada llamada, así que su conteo de obras ilegibles no se suma por año. Datos ficticios.
describe("obras ilegibles en un escaneo por rango de años (revisión del #475)", () => {
  afterEach(() => vi.unstubAllGlobals());

  const repo = () => ({
    obtenerProfesores: vi.fn().mockResolvedValue([{ id: 1, nombres: "Persona", apellidos: "Ficticia", orcid: "0000-0001-2345-6789", scholarId: null, scopusId: null }]),
    buscarPorDoi: vi.fn(), buscarSimilares: vi.fn(), persistirOActualizar: vi.fn().mockResolvedValue(10),
    vincularAutoria: vi.fn().mockResolvedValue(true), obtenerUltimoCorte: vi.fn().mockResolvedValue(null), registrarCorte: vi.fn(),
  });
  const resumenOrcid = (titulo: string, doi?: string) => ({ title: { title: { value: titulo } }, type: "journal-article",
    ...(doi ? { "external-ids": { "external-id": [{ "external-id-type": "doi", "external-id-value": doi }] } } : {}) });

  it("ORCID cuenta una obra ilegible una sola vez aunque el rango tenga varios años", async () => {
    const fetchOrcid = vi.fn(async () => respuestaJson({ group: [
      { "work-summary": [resumenOrcid("Obra ficticia A")] },
      { "work-summary": [resumenOrcid("Obra ficticia ilegible", DOI_QUE_ROMPE)] },
    ] }));
    vi.stubGlobal("fetch", fetchOrcid);
    const unAnio = await ejecutarEscaneo({ fuentes: ["ORCID"], rango: { desde: "2020-01-01", hasta: "2020-12-31" } }, repo() as never);
    const cuatroAnios = await ejecutarEscaneo({ fuentes: ["ORCID"], rango: { desde: "2020-01-01", hasta: "2023-12-31" } }, repo() as never);
    expect(unAnio.obrasIlegibles).toBe(1);
    expect(cuatroAnios.obrasIlegibles).toBe(1);
  });

  it("ORCID con dos obras ilegibles distintas cuenta dos, no una por año", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => respuestaJson({ group: [
      { "work-summary": [resumenOrcid("Ilegible 1", DOI_QUE_ROMPE)] },
      { "work-summary": [resumenOrcid("Ilegible 2", DOI_QUE_ROMPE)] },
    ] })));
    const r = await ejecutarEscaneo({ fuentes: ["ORCID"], rango: { desde: "2021-01-01", hasta: "2023-12-31" } }, repo() as never);
    expect(r.obrasIlegibles).toBe(2);
  });

  it("OpenAlex pide las obras de cada año, así que sus ilegibles de años distintos sí se suman", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      const anio = decodeURIComponent(String(url)).match(/publication_year:(d{4})/)?.[1];
      return respuestaJson({ meta: { next_cursor: null }, results: [
        { title: `Obra ficticia ${anio}` }, { title: `Ilegible ${anio}`, doi: DOI_QUE_ROMPE },
      ] });
    }));
    const r = await ejecutarEscaneo({ fuentes: ["OPENALEX"], rango: { desde: "2020-01-01", hasta: "2023-12-31" } }, repo() as never);
    expect(r.obrasIlegibles).toBe(4);
  });

  it("sin obras ilegibles el resumen no trae el conteo", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => respuestaJson({ group: [{ "work-summary": [resumenOrcid("Obra ficticia A")] }] })));
    const r = await ejecutarEscaneo({ fuentes: ["ORCID"], rango: { desde: "2020-01-01", hasta: "2022-12-31" } }, repo() as never);
    expect(r.obrasIlegibles).toBeUndefined();
  });
});
