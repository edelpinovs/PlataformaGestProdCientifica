# Revisión del PR #465: bitácora al eliminar reconocimientos SNII y PRODEP (#378)

Revisión del [PR #465](https://github.com/edelpinovs/PlataformaGestProdCientifica/pull/465) de `Ared11` (I3, módulo M3). Cierra [#378](https://github.com/edelpinovs/PlataformaGestProdCientifica/issues/378), sub-issue de la bitácora de auditoría (#277): registrar el borrado de un reconocimiento SNII y de uno PRODEP (`registro.eliminado`, módulo `reconocimientos`), con el tipo, el id y el código del profesor, en la misma transacción que el borrado y sin datos personales (D-294).

| Campo | Valor |
|---|---|
| PR | #465 (`Closes #378`) |
| Autor | @Ared11 (I3) |
| Rama | `feat/M3-RF-241-auditoria-borrados-reconocimientos` → `main` |
| Commit revisado | `b14464c`, mezclado con `main` en `70ab48c` (sin conflictos) |
| Fecha de la revisión | 2026-11-28 |
| Revisó | Claude Code, a petición de @edelpinovs (I1) |
| Entorno | Local (Windows 10, Node 24), en una carpeta aparte (`git worktree`), con el cliente de Prisma generado con una URL ficticia. Sin base de datos, sin `next dev` y sin sesión |
| Dictamen | **Aprobable.** Cumple los cuatro puntos del #378, sigue el patrón de las demás bitácoras de borrado y se comporta bien incluso con una base en memoria que deshace la transacción. Los comentarios de abajo son menores y ninguno bloquea |

**Límite de esta revisión:** la hace un agente a petición de I1. No sustituye la aprobación de una persona del equipo (D-006).

## 1. Alcance

| Qué | Cambio | Archivos |
|---|---|---|
| Borrado con constancia | `eliminarReconocimientoSnii` y `eliminarReconocimientoProdep` borran y escriben `registro.eliminado` en una transacción interactiva. Si la constancia falla, el borrado se deshace | `snii/actions.ts`, `prodep/actions.ts` |
| Solo si se quitó la fila | La constancia se escribe únicamente si `deleteMany` borró algo; si no existe, pertenece a una convocatoria o alguien lo borró antes, no se anota nada | ídem |
| Mensajes sin cambio | «Ese reconocimiento ya no existe…» y «No se puede eliminar: … convocatoria» se conservan, ahora como constantes | ídem |
| Resumen | `resumenEliminacionReconocimiento(tipo, id, codigo)` sobre `resumenEliminacion`: «Eliminó el reconocimiento SNII 12 del profesor con código P-0001.» y las entidades `ReconocimientoSnii` y `ReconocimientoProdep` | `reconocimientos/auditoria.ts` y su prueba |
| Pruebas | `auditoria-borrados.test.ts` (SNII y PRODEP con `describe.each`) | `src/app/reconocimientos/` |

Sin cambios de esquema, migración, dependencias ni pantallas. No agrega acciones a `ACCIONES_AUDITORIA`.

## 2. Verificaciones automáticas

| Verificación | Resultado |
|---|---|
| `npm test` (PR mezclado con `main`) | Correcto: 163 archivos, 1960 pruebas |
| `npm run lint` | Correcto |
| `npm run typecheck` | Correcto |
| CI de GitHub (`verificar`, que además corre `npm run build`) y vista previa de Vercel | Correctos (`verificar` en 2 min 5 s) |
| Mezcla con `main` | Sin conflictos; GitHub la marca `MERGEABLE` |
| `npm run build` local | **No lo corrí** (lo cubre el CI) |

## 3. Lo que se revisó y está bien

- **Cumple el #378.** Cada acción guarda su constancia junto con el cambio; hay prueba de que se escribe el evento esperado y de que no se escribe cuando la acción se rechaza; el resumen solo lleva tipo, id y código; las pruebas, lint y typecheck pasan y la descripción lleva `Closes #378`.
- **Es el mismo patrón que ya está en `main`.** La transacción interactiva con `registrarAuditoria(tx, eventoAuditoria(...))` y la constancia solo `if (count > 0)` es la de departamentos y las demás bitácoras de borrado de Catálogos (#277). Se justifica frente a la forma de arreglo que sugería el issue (`$transaction([...])`) porque la constancia depende de si se quitó la fila.
- **Sin datos personales (D-294).** El resumen usa el código del profesor y ningún nombre o correo; la prueba comprueba que no haya `@`.
- **Los permisos no cambian.** `requireModulo("reconocimientos")` sigue siendo lo primero, y ahora devuelve el actor para la bitácora. Sin permiso, no se consulta nada.
- **Los casos de carrera siguen igual.** Si entre la consulta y el borrado alguien lo eliminó o lo ligó a una convocatoria (`borrados === 0`), se vuelve a leer y se devuelve el mensaje que corresponde, sin constancia.
- **El `P2003` se sigue capturando.** El error de llave foránea que lanza `deleteMany` dentro de la transacción la deshace y sale por el `catch` con su mensaje claro.
- **El módulo ya se puede filtrar en la bitácora.** Las opciones de módulo de Administración salen del registro de módulos, así que las constancias de `reconocimientos` aparecen sin tocar `auditoria.ts`.
- **Reglas del equipo.** Solo toca M3 (y reutiliza `resumenEliminacion` de Administración sin editarlo), mensajes en español, datos ficticios, sin dependencias nuevas, y la descripción declara con claridad lo que no se probó.

## 4. Hallazgos

Ninguno bloqueante.

### Detalles menores

- **Las pruebas simulan Prisma.** `auditoria-borrados.test.ts` comprueba las llamadas (evento esperado, ninguna llamada a la bitácora si se rechaza, el error se propaga), pero que la falla de la bitácora «deshaga» el borrado depende de que `$transaction` interactivo de Prisma haga rollback al lanzar. Lo comprobé con una base en memoria (apartado 5) y es lo esperado; no hay una prueba con la base real.
- **Si la bitácora falla, la persona ve la pantalla de error.** La acción deja subir la excepción, igual que hacen las bitácoras de Catálogos. En Convocatorias, en cambio, el #436 captura el fallo y muestra «No se pudo guardar el cambio…» (`NO_SE_GUARDO`). Son dos criterios en el repositorio; conviene que el equipo elija uno.
- **Bloque repetido.** El mismo bloque de unas veinte líneas (consulta previa, transacción, mensaje de carrera) está en `snii/actions.ts` y en `prodep/actions.ts`. Una función compartida evitaría que una cambie sin la otra; no es urgente.
- **El código del profesor se lee antes de la transacción.** Si cambiara entre la consulta y el borrado, la constancia nombraría el código anterior. No es realista en este flujo.

## 5. Pruebas de revisión

Archivo temporal `src/app/reconocimientos/_revision465.test.ts`, borrado después. Reemplaza Prisma por una base en memoria cuyo `$transaction` restaura el estado si algo lanza, y ejecuta `eliminarReconocimientoSnii` de verdad (datos ficticios).

| # | Caso | Resultado |
|---|---|---|
| R1 | Borrado normal | La fila desaparece (0 filas) y hay 1 constancia |
| R2 | La bitácora falla | La excepción sube, la fila **sigue** (1 fila) y no hay constancia (0) |
| R3 | Segundo borrado del mismo id | «Ese reconocimiento ya no existe. Recarga la página.» y sigue habiendo 1 sola constancia |

## 6. Lo que no se probó

- **Un borrado real en el navegador** y la constancia en la bitácora de Administración (el PR también lo declara). No cambia ninguna pantalla.
- **El rollback con la base real:** R2 usa una base en memoria; el comportamiento de `$transaction` interactivo es el documentado por Prisma, pero no lo ejecuté contra Supabase.
- **PRODEP con la base en memoria:** el mismo bloque se prueba con mocks (`describe.each`); R1 a R3 corrieron con SNII.
- **`npm run build`** local.
- **Límite de esta revisión:** no es una revisión independiente. La aprobación en GitHub debe darla otra persona del equipo (D-006).
