// Actualiza las cifras de la wiki (D-221). Cuenta issues, PR, pruebas, modelos y decisiones, y reemplaza
// las marcas `<!-- cifra:clave -->valor<!-- /cifra -->` de las páginas de la wiki.
//
//   npm run wiki:cifras                      cuenta todo, incluidas las pruebas (≈ 30 s), y escribe
//   npm run wiki:cifras -- --solo-mostrar    imprime las cifras sin escribir nada
//   npm run wiki:cifras -- --sin-pruebas     no corre Vitest; las marcas de pruebas quedan como están
//   npm run wiki:cifras -- --wiki <ruta>     carpeta de la wiki (por omisión, ../PlataformaGestProdCientifica.wiki
//                                            o la variable WIKI_DIR)
//
// Requisitos: la CLI `gh` con sesión y un clon de la wiki
// (`git clone https://github.com/edelpinovs/PlataformaGestProdCientifica.wiki.git`).
// El script NO hace commit ni push: la wiki es pública y no pasa por revisión, así que quien lo ejecuta
// mira `git diff` en la wiki y la sube a mano. Solo escribe conteos; nunca nombres ni datos personales.

import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  aplicarCifras,
  avanceCalendario,
  contarArchivosDePrueba,
  contarDecisiones,
  contarModelos,
  fechaLarga,
  formatoMiles,
  leerResultadoVitest,
  textoEstadoPruebas,
  type Cifras,
} from "./lib/wiki-cifras";

// Calendario del proyecto (plan de trabajo): inicio el 8 de septiembre, integración el 9 de diciembre de 2026.
const INICIO = new Date("2026-09-08T00:00:00Z");
const INTEGRACION = new Date("2026-12-09T00:00:00Z");

const raiz = path.resolve(import.meta.dirname, "..");
const args = process.argv.slice(2);
const soloMostrar = args.includes("--solo-mostrar");
const sinPruebas = args.includes("--sin-pruebas");
const indiceWiki = args.indexOf("--wiki");
const carpetaWiki = path.resolve(
  indiceWiki >= 0 ? (args[indiceWiki + 1] ?? "") : (process.env.WIKI_DIR ?? path.join(raiz, "..", "PlataformaGestProdCientifica.wiki")),
);

function ejecutar(comando: string, argumentos: string[]): string {
  return execFileSync(comando, argumentos, { cwd: raiz, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
}

function contarConGh(argumentos: string[]): number {
  return (JSON.parse(ejecutar("gh", [...argumentos, "--json", "number"])) as unknown[]).length;
}

function cifrasDelRepositorio(): Cifras {
  const hoy = new Date();
  const calendario = avanceCalendario(hoy, INICIO, INTEGRACION);
  const requisitos = JSON.parse(
    ejecutar("gh", ["issue", "list", "--label", "requisito", "--state", "all", "--limit", "500", "--json", "state"]),
  ) as { state: string }[];
  const issuesCerrados = contarConGh(["issue", "list", "--state", "closed", "--limit", "5000"]);
  const issuesAbiertos = contarConGh(["issue", "list", "--state", "open", "--limit", "5000"]);
  const archivos = ejecutar("git", ["ls-files"]).split("\n");
  const decisiones = contarDecisiones(readFileSync(path.join(raiz, "docs", "DECISIONES.md"), "utf8"));

  const cifras: Cifras = {
    fecha: fechaLarga(hoy),
    semana: String(calendario.semana),
    totalSemanas: String(calendario.totalSemanas),
    diasIntegracion: String(calendario.diasParaIntegracion),
    rfCerrados: String(requisitos.filter((r) => r.state === "CLOSED").length),
    rfTotal: String(requisitos.length),
    issuesCerrados: String(issuesCerrados),
    issuesAbiertos: String(issuesAbiertos),
    issuesTotal: String(issuesCerrados + issuesAbiertos),
    prIntegrados: String(contarConGh(["pr", "list", "--state", "merged", "--limit", "5000"])),
    modelos: String(contarModelos(readFileSync(path.join(raiz, "prisma", "schema.prisma"), "utf8"))),
    decisiones: String(decisiones.total),
    ultimaDecision: `D-${decisiones.ultima}`,
    decisionesVigentes: String(decisiones.vigentes),
    decisionesPendientes: String(decisiones.pendientes),
    archivosPrueba: String(contarArchivosDePrueba(archivos)),
    registrosPrueba: String(archivos.filter((r) => r.startsWith("docs/pruebas/") && r.endsWith(".md")).length),
  };

  if (!sinPruebas) {
    const carpeta = mkdtempSync(path.join(tmpdir(), "wiki-cifras-"));
    const salida = path.join(carpeta, "vitest.json");
    try {
      // Un fallo de alguna prueba no detiene el conteo: se publica cuántas fallan.
      try {
        // Se llama a Vitest con el mismo Node, sin shell, para que funcione igual en Windows y en Linux.
        ejecutar(process.execPath, [
          path.join(raiz, "node_modules", "vitest", "vitest.mjs"),
          "run",
          "--pool=vmThreads",
          "--reporter=json",
          `--outputFile=${salida}`,
        ]);
      } catch {
        if (!existsSync(salida)) throw new Error("Vitest no produjo resultados. Corre `npm test` para ver el error.");
      }
      const resultado = leerResultadoVitest(readFileSync(salida, "utf8"));
      cifras.pruebas = formatoMiles(resultado.total);
      cifras.pruebasVerdes = formatoMiles(resultado.verdes);
      cifras.archivosConPruebas = String(resultado.archivos);
      cifras.estadoPruebas = textoEstadoPruebas(resultado.total, resultado.verdes);
    } finally {
      rmSync(carpeta, { recursive: true, force: true });
    }
  }
  return cifras;
}

function main() {
  const cifras = cifrasDelRepositorio();
  console.log("Cifras calculadas:");
  for (const [clave, valor] of Object.entries(cifras)) console.log(`  ${clave}: ${valor}`);
  if (soloMostrar) return;

  if (!existsSync(carpetaWiki)) {
    console.error(
      `\nNo encontré la wiki en ${carpetaWiki}.\nClónala con: git clone https://github.com/edelpinovs/PlataformaGestProdCientifica.wiki.git\n` +
        "y pasa su ruta con --wiki o con la variable WIKI_DIR.",
    );
    process.exitCode = 1;
    return;
  }

  const sinCifra = new Set<string>();
  let paginasCambiadas = 0;
  for (const archivo of readdirSync(carpetaWiki).filter((f) => f.endsWith(".md"))) {
    const ruta = path.join(carpetaWiki, archivo);
    const original = readFileSync(ruta, "utf8");
    const r = aplicarCifras(original, cifras);
    r.sinCifra.forEach((c) => sinCifra.add(c));
    if (r.texto !== original) {
      writeFileSync(ruta, r.texto);
      paginasCambiadas += 1;
      console.log(`  actualizada: ${archivo}`);
    }
  }
  console.log(`\n${paginasCambiadas} página(s) de la wiki actualizada(s).`);
  if (sinCifra.size) console.log(`Marcas sin cifra (no se tocaron): ${[...sinCifra].join(", ")}`);
  console.log(`Revisa con: git -C "${carpetaWiki}" diff\nEl script no hace commit ni push: la wiki es pública y la subes tú.`);
}

main();
