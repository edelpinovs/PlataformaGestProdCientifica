# Revisión del PR #491: historial de cargas de Convocatorias con paginación, búsqueda, orden y filtros (#113)

Revisión del [PR #491](https://github.com/edelpinovs/PlataformaGestProdCientifica/pull/491) de `Grillo-de-Alambre`, responsable del módulo de Convocatorias. Cierra [#113](https://github.com/edelpinovs/PlataformaGestProdCientifica/issues/113) (D-009).

| Campo | Valor |
|---|---|
| PR | #491 (`Closes #113`) |
| Autor | @Grillo-de-Alambre |
| Rama | `feat/M5-113-historial-cargas` → `main` |
| Commit revisado | `3b0d0c4` (ya contiene `main` en `3ffca91`) |
| Fecha de la revisión | 2026-11-29 |
| Revisó | @edelpinovs (I1), con Claude Code |
| Entorno | Local (Windows 10, Node 24), en una carpeta aparte (`git worktree`). Sin base de datos y sin `next dev` |
| Resultado | **Aprobable con comentarios.** Resuelve lo urgente del #113: desde la carga 11 ya se ven y se pueden eliminar todas. Sigue la pieza compartida, como Grados, SNII y PRODEP. Hay dos detalles en la búsqueda y en el orden por «Archivo» (hallazgos 1 y 2), ninguno bloqueante |

## 1. Alcance

| Archivo | Cambio |
|---|---|
| `src/modules/convocatorias/historial-listado.ts` (nuevo) | Definición del listado: columnas permitidas (convocatoria, archivo, estado, fecha); orden inicial por fecha descendente; filtros de estado y programa; búsqueda por palabras (cada palabra coincide con el archivo, el programa, el año o el estado); orden para Prisma |
| `historial-listado.test.ts` (nuevo, 7 pruebas) | Orden por omisión y por columna, columna no permitida, búsqueda por palabras, nombre normalizado, escape y filtros |
| `src/app/convocatorias/page.tsx` | `count` + `findMany` con `where`, `orderBy`, `skip` y `take` en lugar de `take: 10`. Usa `<BarraListado>`, `<EncabezadoOrdenable>` y `<PaginacionListado>`. El título del panel muestra el total filtrado; las tarjetas de arriba siguen contando todo |

Sin cambios de esquema, migración ni dependencias. Solo toca el módulo de Convocatorias y usa la pieza compartida sin modificarla. Las acciones de cada fila (*Ver balance*, *Volver a leer* y *Eliminar*) no cambian.

## 2. Verificaciones automáticas

| Verificación | Resultado |
|---|---|
| `npm test` | Correcto: 170 archivos, 2035 pruebas |
| `npm run lint` | Correcto |
| `npm run typecheck` | Correcto |
| `npm run build` | Correcto |
| CI de GitHub (`verificar`) y vista previa de Vercel | Correctos |
| Prueba temporal de la búsqueda (no se subió) | Pasé `filtroHistorial` por «11», «en revisión», «snii», «s» y «27 nov» para ver la condición que llega a Prisma. Resultado en el hallazgo 1 |

## 3. Lo que se revisó y está bien

- **Lo urgente queda resuelto.** Sin el `take: 10` fijo, las cargas anteriores a las 10 más recientes ya se ven, se paginan y se pueden eliminar.
- **La lista permitida de columnas.** La columna de orden se valida contra `LISTADO_HISTORIAL.columnas` y se traduce a un `orderBy` fijo. «archivoRuta» se rechaza con aviso en español. El desempate por `id` lo agrega `ordenarPor`.
- **La búsqueda por palabras** es más útil que un solo `contains`: con «snii 2026» se busca SNII y además 2026. El texto se escapa con `escaparBusqueda`. La forma normalizada solo lleva `[a-z0-9-]`, así que no necesita escaparse.
- **Los filtros de estado y programa** se validan con la pieza compartida, y un valor inexistente muestra el aviso. El filtro de programa y la búsqueda no se pisan, porque la búsqueda va dentro del `AND`.
- **Los totales.** El panel muestra el total filtrado y las tarjetas («Archivos cargados», «Confirmadas») siguen contando todo el historial, como pide el #113.
- **Eliminar regresa sin la búsqueda.** Lo acepta `PAUTA_VISUAL.md` (línea 234): «es aceptable porque el mensaje de éxito se muestra arriba».

## 4. Hallazgos

### Hallazgo 1 (bajo): la búsqueda compara con la ruta completa, que incluye una marca de tiempo oculta

El archivo se guarda como `snii/2026/20261127T101112-resultados.pdf` (`rutaArchivo`), pero la fila solo muestra `resultados.pdf`. La búsqueda hace `contains` sobre toda la ruta. Mi prueba temporal mostró que:

- **«11» solo se compara con la ruta.** Encuentra cualquier carga con «11» en la marca de tiempo (mes, día u hora), aunque en la fila no aparezca ningún 11.
- **«27 nov» no busca la fecha que se ve** («27 nov 2026»): ninguna palabra se compara con `creadaEn`. «27» coincide solo si la marca de tiempo lo trae, y «nov» no coincide nunca.

En la práctica habrá pocas cargas y el efecto es menor, pero la regla pide buscar en lo que la fila muestra.

**Qué hacer:**

- No comparar con la ruta las palabras que solo tienen números, salvo el año de cuatro cifras, que ya se compara con la convocatoria.
- Para la fecha: aceptar `AAAA`, `AAAA-MM` o `AAAA-MM-DD` como rango sobre `creadaEn`, como hace `rangoFechaBusqueda` en Reconocimientos. O decir en el texto de ayuda que la fecha no se busca.

### Hallazgo 2 (bajo): ordenar por «Archivo» no ordena por el nombre que se ve

`archivo: (dir) => ({ archivoRuta: dir })` ordena por la ruta, que empieza con programa, año y marca de tiempo. El resultado es el mismo que ordenar por convocatoria y luego por fecha, no por el nombre del archivo. Quien pulse «Archivo» esperaría un orden alfabético por nombre. El PR lo explica: Prisma no puede ordenar por el nombre sin una columna aparte.

**Qué hacer (una de dos):**

- Dejar «Archivo» sin orden y justificarlo en el #113. La regla permite excepciones justificadas en el issue.
- O aceptarlo, con una nota en el issue para que quede como decisión del módulo.

Agregar una columna con el nombre exigiría una migración, y no vale la pena por esto.

### Detalles menores

- **«Convocatoria» ordena solo por año.** SNII 2026 y PRODEP 2026 quedan mezclados por `id`. Agregar el programa como segundo criterio los agrupa: `[{ convocatoria: { anio: dir } }, { convocatoria: { programa: dir } }]`, con el desempate por `id` al final.
- **Una sola letra encuentra mucho.** Con «s», la búsqueda coincide con SNII, «Procesando» y «En revisión», además de cualquier ruta con «s». Es coherente con la regla («algo de la fila coincide»), pero conviene saberlo.
- **Sin prueba de la página.** Las reglas tienen prueba; no hay una que compruebe que la página pasa `where`, `skip` y `take` a Prisma. Es igual en los demás listados.

## 5. Lo que no se probó

- **El listado con datos.** Como dice el PR, hoy no hay cargas en la base compartida, y crear once para ver la paginación escribiría en ella. El autor revisó la barra, los avisos, el estado vacío y los tres temas sin datos. Yo no abrí el navegador.
- **Eliminar y volver a leer** tras buscar o paginar: no cambian, y no los ejecuté.
- **Límite de esta revisión:** el revisor (I1) es otra persona que el autor. La revisión la hizo un agente, así que la aprobación en GitHub queda a cargo de I1 (D-006).
