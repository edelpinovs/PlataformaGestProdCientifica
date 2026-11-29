# Revisión del PR #467: filas de convocatoria sin Editar ni Eliminar y con «Resultado oficial» (#439)

Revisión del [PR #467](https://github.com/edelpinovs/PlataformaGestProdCientifica/pull/467) de `Ared11` (I3, módulo M3). Cierra [#439](https://github.com/edelpinovs/PlataformaGestProdCientifica/issues/439): por D-107, un reconocimiento SNII o PRODEP que forma parte de un resultado oficial de convocatoria no se edita ni se elimina, pero su fila no decía por qué y todavía ofrecía *Eliminar*, que el servidor rechazaba.

| Campo | Valor |
|---|---|
| PR | #467 (`Closes #439`) |
| Autor | @Ared11 (I3) |
| Rama | `feat/M3-439-resultado-oficial-convocatoria` → `main` |
| Commit revisado | `9370f5f`, mezclado con `main` (la base del PR coincide con `main`, sin conflictos) |
| Fecha de la revisión | 2026-11-28 |
| Revisó | Claude Code, a petición de @edelpinovs (I1) |
| Entorno | Local (Windows 10, Node 24), en una carpeta aparte (`git worktree`), con el cliente de Prisma generado con una URL ficticia y Chrome aislado para la prueba visual. Sin base de datos, sin `next dev` y sin sesión |
| Dictamen | **Aprobable.** Cumple los cinco puntos del #439, deja las Server Actions como estaban y se ve bien en claro, oscuro y celular, incluida la fila PRODEP de convocatoria que el PR no pudo ver. Los comentarios son menores y ninguno bloquea |

**Límite de esta revisión:** la hace un agente a petición de I1. No sustituye la aprobación de una persona del equipo (D-006).

## 1. Alcance

| Qué | Cambio | Archivos |
|---|---|---|
| Acciones de la fila | `esModificable(reconocimiento)` decide: con `convocatoriaId === null` se muestran Editar y Eliminar; si no, no se muestra ninguna | `snii/fila.tsx`, `prodep/fila.tsx` |
| Etiqueta | `<ResultadoOficial>` ocupa su lugar: «Resultado oficial» con la explicación en el `title` (escritorio), visible debajo en celular y oculta a los lectores de pantalla la copia visible (`aria-hidden`) para que la oigan una vez (`sr-only`) | `reconocimientos/resultado-oficial.tsx` |
| Textos y regla | `ETIQUETA_RESULTADO_OFICIAL`, `EXPLICACION_RESULTADO_OFICIAL` y `esModificable` | `modules/reconocimientos/resultado-oficial.ts` y su prueba |
| Pruebas | La prueba del #389 que esperaba *Eliminar* en filas de convocatoria se reemplaza por las del #439 | `reconocimientos/fila.test.tsx` |

Las Server Actions no cambian: siguen rechazando editar y eliminar estos registros (el #465 las ocupa para la bitácora). Sin cambios de esquema, migración ni dependencias.

## 2. Verificaciones automáticas

| Verificación | Resultado |
|---|---|
| `npm test` (PR mezclado con `main`) | Correcto: 164 archivos, 1964 pruebas (coincide con el PR) |
| `npm run lint` | Correcto |
| `npm run typecheck` | Correcto |
| CI de GitHub (`verificar`) y vista previa de Vercel | Correctos (`verificar` en 2 min 4 s) |
| Mezcla con `main` | Sin conflictos; GitHub la marca `MERGEABLE` |
| Prueba visual en Chrome (apartado 5) | Correcta en claro, oscuro y celular |
| `npm run build` local | **No lo corrí** (lo cubre el CI) |

## 3. Lo que se revisó y está bien

- **Cumple el #439.** Una fila de convocatoria no ofrece Editar ni Eliminar y muestra «Resultado oficial» con su explicación, también en celular; las filas capturadas a mano conservan las dos acciones; los textos están en español y solo hay colores con nombre (`bg-superficie-alt`, `text-texto-2`, `text-texto-3`); se declara la revisión visual.
- **Una sola regla.** `esModificable` vive en el módulo con su prueba y la usan SNII y PRODEP, así que las dos filas no pueden discrepar.
- **El servidor sigue siendo la barrera.** Ocultar los botones no es seguridad y el PR no pretende serlo: `eliminarReconocimientoSnii` y `eliminarReconocimientoProdep` siguen rechazando los registros ligados a convocatoria.
- **La explicación llega a quien no tiene cursor.** En celular se lee debajo de la etiqueta; en escritorio va en `title`; para lectores de pantalla va una sola vez en `sr-only`.
- **Sin cambios que afecten a otros módulos.** Solo toca archivos de M3, ordenados junto a los de la fila.
- **Coordinación con el #389.** El issue pedía integrar primero el #389 (acciones con icono); ya estaba en `main`, y el PR reemplaza la prueba que lo contradecía.

## 4. Hallazgos

Ninguno bloqueante.

### Detalles menores

- **En escritorio la explicación solo está en el `title`.** Quien navega con teclado y ve la pantalla no puede leerla (el `<span>` no recibe foco y los tooltips del `title` no salen con Tab). Los lectores de pantalla sí la oyen (`sr-only`) y en celular está a la vista. Si se quiere cubrir el caso, bastaría hacer la etiqueta enfocable (`tabIndex={0}`) o mostrar la explicación también en escritorio; no es un incumplimiento de lo que pide el #439.
- **La etiqueta se dibuja a mano.** Repite las clases de `EtiquetaEstado` (`rounded-full px-2.5 py-1 text-xs font-medium`) porque esa pieza solo tiene tonos de éxito, aviso y error. La pauta pide usar las piezas de `@/components/ui`; un tono neutro en `EtiquetaEstado` serviría a ésta y a otras («No activo»), pero sería un cambio en `src/components/` que hay que avisar.
- **Las pruebas comprueban el texto del marcado.** `fila.test.tsx` busca cadenas y una expresión regular sobre `renderToStaticMarkup`; funciona, pero un cambio de clases (`sm:hidden`) las rompería sin que cambie el comportamiento. La prueba visual del apartado 5 cubre lo que el marcado no muestra.
- **PRODEP de convocatoria sin datos de demostración.** El PR lo dice: esa fila solo la cubren las pruebas. La prueba del apartado 5 la dibuja aparte y confirma que usa la misma pieza.

## 5. Pruebas de revisión

Archivo temporal `src/app/reconocimientos/_revision467.navegador.mjs`, borrado después. Reutiliza el arnés `probarEnChrome` de `src/app/produccion/` (Chrome aislado, sin perfil personal ni base). Dibuja cuatro filas reales (`FilaSnii` y `FilaProdep`, una capturada a mano y una de convocatoria cada una) dentro de `claseTabla.tabla`, con las acciones del servidor y los formularios de edición como dobles.

| # | Qué comprueba | Claro | Oscuro | Celular (390 px) |
|---|---|---|---|---|
| R1 | Hay cuatro filas y los botones son `Editar+Eliminar` en las manuales y ninguno en las de convocatoria | Correcto | Correcto | Correcto |
| R2 | «Resultado oficial» aparece solo en las dos filas de convocatoria | Correcto | Correcto | Correcto |
| R3 | La explicación visible está oculta en escritorio y a la vista en celular | Oculta | Oculta | A la vista |
| R4 | Cada fila de convocatoria tiene su copia `sr-only` (dos en total) | Correcto | Correcto | Correcto |
| R5 | No hay desplazamiento horizontal | Correcto | Correcto | Correcto |

Además se revisaron las tres capturas. En escritorio la etiqueta queda a la derecha, alineada con los iconos de las filas manuales y legible en ambos temas; en celular se ve bajo los datos de la fila, con la explicación en dos líneas.

**Alcance de esta prueba:** la tabla se dibujó sin el `Panel` de la página, así que el fondo de la etiqueta (`bg-superficie-alt`) se ve sobre el fondo de la página y no sobre el panel; con datos ficticios y sin `Marco`, el contraste real dentro de la pantalla no se midió.

## 6. Lo que no se probó

- **La pantalla completa con sesión y datos reales** (`/reconocimientos/snii` y `/prodep` con filas de convocatoria de la base). El PR declara su propia revisión con la fila de demostración; no la repetí.
- **El contraste de la etiqueta dentro del panel real**, ni con lector de pantalla (NVDA o VoiceOver).
- **`npm run build`** local.
- **Límite de esta revisión:** no es una revisión independiente. La aprobación en GitHub debe darla otra persona del equipo (D-006).
