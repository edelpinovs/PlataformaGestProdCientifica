# Revisión del PR #485: acciones Editar y Eliminar con icono en Cuerpos académicos (#484)

Revisión del [PR #485](https://github.com/edelpinovs/PlataformaGestProdCientifica/pull/485) de `marisleidysvazquez8293-arch` (I4, módulo M4 Cuerpos académicos). Cierra [#484](https://github.com/edelpinovs/PlataformaGestProdCientifica/issues/484): las filas del listado, de integrantes y de LGAC mostraban los textos «Editar», «Eliminar» y «Quitar» en lugar del lápiz y la papelera que pide la pauta visual (D-233), como ya hacen Catálogos y Reconocimientos (#389).

| Campo | Valor |
|---|---|
| PR | #485 (`Closes #484`) |
| Autora | @marisleidysvazquez8293-arch (I4) |
| Rama | `feat/M4-acciones-icono-fila` → `main` |
| Commit revisado | `077848d`, mezclado con `main` (la base del PR iba atrás; la mezcla no tuvo conflictos) |
| Fecha de la revisión | 2026-11-29 |
| Revisó | Claude Code, a petición de @edelpinovs (I1) |
| Entorno | Local (Windows 10, Node 24), en una carpeta aparte (`git worktree`), con el cliente de Prisma generado con una URL ficticia y Chrome aislado para la prueba visual. Sin base de datos y sin sesión |
| Dictamen | **Aprobable.** Cumple los seis puntos del #484 con un cambio de marcado muy acotado, sin tocar las Server Actions. Se vio en claro, oscuro y celular con las páginas reales. Los comentarios son menores y ninguno bloquea |

**Límite de esta revisión:** la hace un agente a petición de I1. No sustituye la aprobación de una persona del equipo (D-006).

## 1. Alcance

| Qué | Cambio | Archivo |
|---|---|---|
| Listado de cuerpos | Lápiz y papelera con `aria-label` («Editar …», «Eliminar …») y `title` | `cuerpos-academicos/fila.tsx` |
| Integrantes | Lápiz y papelera; la papelera se llama «Quitar integrante …» y su `title` dice «Quitar» | `cuerpos-academicos/[id]/fila.tsx` |
| LGAC | Lápiz y papelera con `aria-label` y `title` | `cuerpos-academicos/[id]/fila-lgac.tsx` |
| Pruebas | Una prueba por fila: `aria-label` y `title` presentes, dos iconos y ningún texto «Editar», «Eliminar» ni «Quitar» | `cuerpos-academicos/fila.test.tsx` |

Los botones de guardar, cancelar y confirmar el borrado conservan su texto, el enlace «Registrar» o el conteo de la columna LGAC no cambian y las Server Actions no se tocan. La celda de acciones deja de llevar `whitespace-nowrap` y envuelve los dos botones en un `div` con `flex justify-end gap-1`. Sin cambios de esquema, migración ni dependencias.

## 2. Verificaciones automáticas

| Verificación | Resultado |
|---|---|
| `npm test` (PR mezclado con `main`) | Correcto: 169 archivos, 2028 pruebas (coincide con el PR) |
| `npm run lint` | Correcto |
| `npm run typecheck` | Correcto |
| `pauta-visual.test.ts` | Correcta (va dentro de `npm test`) |
| CI de GitHub (`verificar`) y vista previa de Vercel | Correctos (`verificar` en 1 min 44 s) |
| Mezcla con `main` | Sin conflictos; GitHub la marca `MERGEABLE` |
| Prueba visual en Chrome (apartado 5) | Correcta en claro, oscuro y celular |
| `npm run build` local | **No lo corrí** (lo cubre el CI) |

## 3. Lo que se revisó y está bien

- **Cumple el #484.** Las tres filas muestran lápiz y papelera con `aria-label` que nombra la acción y el registro, y con `title`; el celular los conserva a la vista y sin desplazamiento horizontal (apartado 5); solo colores con nombre, con `pauta-visual.test.ts` en verde; `Closes #484` en la descripción.
- **El nombre accesible no cambia.** Cada botón conserva su `aria-label` de antes, de modo que los lectores de pantalla anuncian lo mismo; solo se suma el `title`.
- **La papelera de integrantes sigue llamándose «Quitar».** Era la distinción que pedía el issue: no se elimina a la persona, se la quita del cuerpo.
- **Las acciones del servidor no se tocan.** El cambio es solo de marcado, así que los permisos, las validaciones y la bitácora (#479) quedan como están.
- **Una sola pieza de la pauta.** Usa `claseAccionIcono`, `Icono` e `ICONOS` de `@/components/ui`, sin clases propias, igual que Catálogos y Reconocimientos.
- **Solo toca M4**, con datos ficticios en las pruebas.

## 4. Hallazgos

Ninguno bloqueante.

### Detalles menores

- **La descripción deja sin marcar la revisión en el navegador** ni la prueba de «editar y eliminar siguen funcionando tras buscar, ordenar y paginar», y el #484 pide declarar la revisión visual. La visual se cubrió aquí (apartado 5); lo funcional con sesión no se probó (apartado 6). La descripción también conserva el pie «Made with Cursor».
- **Tras editar o eliminar, el listado vuelve sin la búsqueda, el orden ni la página.** Las acciones redirigen a `/cuerpos-academicos?editado=…` o `?eliminado=…` sin conservar los parámetros. No lo introduce este PR (las acciones no cambian) y es el mismo defecto que ya se señaló en SNII (#433); el punto del #484 «siguen funcionando igual, también tras buscar, ordenar y paginar» se cumple en cuanto a que funcionan igual que antes, pero «igual» incluye perder el estado del listado.
- **Convocatorias sigue con texto.** `convocatorias/fila.tsx` y `revision/[id]/fila-revision.tsx` todavía usan `claseAccionFila` con la palabra. Queda fuera de este issue.
- **Tamaño de los iconos.** Cada botón mide 36 × 36 px (`h-9 w-9`), por encima de los 24 px mínimos de las pautas de accesibilidad y por debajo de los 44 px que recomiendan algunas guías para el celular; es el mismo tamaño de las demás pantallas con `claseAccionIcono`.

## 5. Pruebas de revisión

Archivo temporal `src/app/cuerpos-academicos/_vis485.navegador.mjs`, borrado después (y un cambio de una línea en `pruebas-navegador.mjs`, para que su doble de `next/navigation` exporte `notFound`, también revertido). Reutiliza el arnés `probarEnChrome` de `src/app/produccion/` (Chrome aislado, sin perfil personal ni base) y renderiza las **páginas reales** del listado y del detalle de un cuerpo con la sesión, Prisma, las Server Actions y el `Marco` como dobles y datos ficticios: un cuerpo con líder, dos integrantes y una LGAC.

| # | Qué comprueba | Claro (1280 px) | Oscuro (1280 px) | Celular (390 px) |
|---|---|---|---|---|
| R1 | Listado: la primera fila tiene exactamente los botones «Editar» y «Eliminar» | Correcto | Correcto | Correcto |
| R2 | Detalle: hay botones «Quitar» (integrantes) y «Eliminar» (LGAC) | Correcto | Correcto | Correcto |
| R3 | Ninguna celda de las filas contiene solo el texto «Editar», «Eliminar» o «Quitar» | Correcto | Correcto | Correcto |
| R4 | Sin desplazamiento horizontal y el primer icono queda dentro de la pantalla | Correcto | Correcto | Correcto |

Además se examinaron a ojo tres capturas: el detalle en claro, el detalle en celular y el listado en celular. En el detalle de escritorio los iconos quedan alineados a la derecha de cada integrante y de cada LGAC; en celular, el listado los muestra a un lado de los datos del cuerpo y el detalle los deja en la última columna de cada integrante, sin cortar texto ni forzar el ancho. El listado de escritorio y las capturas en tema oscuro pasaron las mismas comprobaciones, pero no se examinaron a ojo.

## 6. Lo que no se probó

- **Editar, eliminar y quitar de verdad, con sesión**: el arnés usa Server Actions de mentira. Como el PR no las cambia, el riesgo es bajo, pero no se hizo clic en una fila real ni se comprobó qué pasa tras buscar, ordenar y paginar.
- **Con la base real y los permisos reales.**
- **Un lector de pantalla.**
- **`npm run build`** local.
- **Límite de esta revisión:** no es una revisión independiente. La aprobación en GitHub debe darla otra persona del equipo (D-006).
