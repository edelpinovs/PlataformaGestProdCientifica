// Lógica pura de `npm run wiki:cifras`: cuenta lo que se publica como cifra en la wiki y reemplaza
// las marcas `<!-- cifra:clave -->valor<!-- /cifra -->` de sus páginas. No lee archivos ni llama a
// GitHub: eso lo hace scripts/wiki-cifras.ts. Solo maneja conteos; nunca nombres ni datos personales.

export type Cifras = Record<string, string>;

const MARCA = /<!-- cifra:([A-Za-z0-9]+) -->([\s\S]*?)<!-- \/cifra -->/g;

/** Reemplaza el contenido de cada marca por su cifra. Las claves sin cifra se dejan igual y se avisan. */
export function aplicarCifras(texto: string, cifras: Cifras): { texto: string; usadas: string[]; sinCifra: string[] } {
  const usadas = new Set<string>();
  const sinCifra = new Set<string>();
  const nuevo = texto.replace(MARCA, (original, clave: string) => {
    if (!(clave in cifras)) {
      sinCifra.add(clave);
      return original;
    }
    usadas.add(clave);
    return `<!-- cifra:${clave} -->${cifras[clave]}<!-- /cifra -->`;
  });
  return { texto: nuevo, usadas: [...usadas], sinCifra: [...sinCifra] };
}

/** 1925 → «1,925»: la wiki separa los miles con coma. */
export function formatoMiles(n: number): string {
  return n.toLocaleString("en-US");
}

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

/** «29 de noviembre de 2026», con la fecha del día en UTC. */
export function fechaLarga(fecha: Date): string {
  return `${fecha.getUTCDate()} de ${MESES[fecha.getUTCMonth()]} de ${fecha.getUTCFullYear()}`;
}

const MS_DIA = 24 * 60 * 60 * 1000;

/** Semana del proyecto (1 = la del inicio) y días que faltan para la integración final (0 si ya pasó). */
export function avanceCalendario(hoy: Date, inicio: Date, integracion: Date) {
  const dia = (f: Date) => Math.floor(Date.UTC(f.getUTCFullYear(), f.getUTCMonth(), f.getUTCDate()) / MS_DIA);
  const semana = Math.max(1, Math.floor((dia(hoy) - dia(inicio)) / 7) + 1);
  const totalSemanas = Math.ceil((dia(integracion) - dia(inicio)) / 7);
  return { semana, totalSemanas, diasParaIntegracion: Math.max(0, dia(integracion) - dia(hoy)) };
}

/** Cuenta las filas `| D-xxx |` de DECISIONES.md: total, número de la última, vigentes y pendientes. */
export function contarDecisiones(markdown: string) {
  const filas = markdown.split("\n").filter((l) => /^\| D-\d+ \|/.test(l));
  const estado = (l: string) => l.replace(/\|\s*$/, "").split("|").pop()?.trim() ?? "";
  const numeros = filas.map((l) => Number(/^\| D-(\d+) /.exec(l)?.[1]));
  return {
    total: filas.length,
    ultima: numeros.length ? Math.max(...numeros) : 0,
    vigentes: filas.filter((l) => estado(l) === "vigente").length,
    pendientes: filas.filter((l) => estado(l) === "pendiente").length,
  };
}

/** Número de modelos de `prisma/schema.prisma`. */
export function contarModelos(schema: string): number {
  return (schema.match(/^model \w+ \{/gm) ?? []).length;
}

/** Cuántos archivos de prueba hay en una lista de rutas (`git ls-files`). */
export function contarArchivosDePrueba(rutas: string[]): number {
  return rutas.filter((r) => /\.test\.tsx?$/.test(r)).length;
}

/** Resultado de `vitest --reporter=json`: totales y cuántas pasaron. */
export function leerResultadoVitest(json: string): { total: number; verdes: number; archivos: number } {
  const r = JSON.parse(json) as { numTotalTests?: number; numPassedTests?: number; testResults?: unknown[] };
  if (typeof r.numTotalTests !== "number" || typeof r.numPassedTests !== "number") {
    throw new Error("El resultado de Vitest no trae los totales esperados.");
  }
  return { total: r.numTotalTests, verdes: r.numPassedTests, archivos: r.testResults?.length ?? 0 };
}

/** Texto de «todas en verde» o «N fallan», sin esconder los fallos. */
export function textoEstadoPruebas(total: number, verdes: number): string {
  const fallan = total - verdes;
  return fallan === 0 ? "todas en verde" : `${fallan} ${fallan === 1 ? "falla" : "fallan"}`;
}
