# Revisión del PR #479: bitácora al eliminar cuerpos académicos, LGAC e integrantes (#379)

Revisión del [PR #479](https://github.com/edelpinovs/PlataformaGestProdCientifica/pull/479) de `marisleidysvazquez8293-arch` (I4, módulo M4 Cuerpos académicos). Cierra [#379](https://github.com/edelpinovs/PlataformaGestProdCientifica/issues/379), el último sub-issue de la bitácora de auditoría (#277): registrar la eliminación de un cuerpo académico, una LGAC y quitar a un integrante (`registro.eliminado`, módulo `cuerpos-academicos`), en la misma transacción, con identificadores y sin datos personales (D-294).

| Campo | Valor |
|---|---|
| PR | #479 (`Closes #379`) |
| Autora | @marisleidysvazquez8293-arch (I4) |
| Rama | `feat/M4-auditoria-borrados-ca` → `main` |
| Commit revisado | `5a899aa`, mezclado con `main` (la base del PR iba atrás; la mezcla no tuvo conflictos) |
| Fecha de la revisión | 2026-11-29 |
| Revisó | Claude Code, a petición de @edelpinovs (I1) |
| Entorno | Local (Windows 10, Node 24), en una carpeta aparte (`git worktree`), con el cliente de Prisma generado con una URL ficticia. Sin base de datos y sin sesión |
| Dictamen | **Aprobable con comentarios.** Cumple los cuatro puntos del #379, sigue el patrón de las demás bitácoras de borrado y se comporta bien con una base en memoria que deshace la transacción. Los comentarios son menores y ninguno bloquea. Al integrarlo, el #277 queda sin sub-issues pendientes |

**Límite de esta revisión:** la hace un agente a petición de I1. No sustituye la aprobación de una persona del equipo (D-006).

## 1. Alcance

| Qué | Cambio | Archivos |
|---|---|---|
| Cuerpo académico | `eliminarCuerpo` borra y escribe `registro.eliminado` en una transacción interactiva, solo si el borrado quitó la fila. Resumen: «Eliminó el cuerpo académico «CA-01» (id 7).» | `cuerpos-academicos/actions.ts` |
| LGAC | `eliminarLgac` pasa a transacción interactiva con su constancia. Resumen: «Eliminó la LGAC 12 del cuerpo académico «CA-01».» | `cuerpos-academicos/[id]/actions.ts` |
| Integrante | `quitarIntegrante` escribe la constancia dentro de la misma transacción que ya quitaba al integrante, limpiaba al líder y desvinculaba las LGAC. Resumen: «Eliminó al integrante con código TC01 del cuerpo académico «CA-01».» (o «con id N» si no hay código) | ídem |
| Pruebas | `auditoria-borrados.test.ts`: evento esperado de los tres, sin nombres, sin registro si la acción se rechaza, falla de la bitácora en el cuerpo | `cuerpos-academicos/auditoria-borrados.test.ts` |

Sin cambios de esquema, migración ni dependencias. No agrega acciones a `ACCIONES_AUDITORIA` ni toca `src/modules/administracion/auditoria.ts`: reutiliza `resumenEliminacion` y `eventoAuditoria`.

## 2. Verificaciones automáticas

| Verificación | Resultado |
|---|---|
| `npm test` (PR mezclado con `main`) | Correcto: 166 archivos, 2013 pruebas |
| `npm run lint` | Correcto |
| `npm run typecheck` | Correcto |
| CI de GitHub (`verificar`, que además corre `npm run build`) y vista previa de Vercel | Correctos (`verificar` en 2 min 34 s) |
| Mezcla con `main` | Sin conflictos; GitHub la marca `MERGEABLE` |
| `npm run build` local | **No lo corrí** (lo cubre el CI) |

## 3. Lo que se revisó y está bien

- **Cumple el #379.** Cada acción guarda su constancia junto con el cambio; hay prueba de que se escribe el evento esperado y de que no se escribe cuando la acción se rechaza; el resumen solo lleva la clave del cuerpo y el id o código de lo quitado; `Closes #379` en la descripción.
- **Mismo patrón que `main`.** Transacción interactiva con `registrarAuditoria(tx, eventoAuditoria(...))` y constancia solo si `count > 0`, como Catálogos (#376) y los reconocimientos (#378). El `P2003` del cuerpo se sigue capturando.
- **Sin datos personales (D-294).** Los resúmenes usan la clave del cuerpo, ids y el código del profesor; los nombres del cuerpo, de la línea y de la persona quedan fuera, y las pruebas lo comprueban.
- **La constancia entra en la transacción que ya existía.** En `quitarIntegrante`, si falla cualquier paso posterior (limpiar al líder o desvincular las LGAC), se deshace todo, la constancia incluida (R3).
- **Los permisos no cambian.** `requireModulo("cuerpos-academicos")` sigue siendo lo primero y ahora devuelve el actor para la bitácora. Los mensajes de error se conservan y los casos de carrera (alguien lo borró antes) siguen devolviendo su mensaje sin constancia.
- **El módulo se puede filtrar en la bitácora** de Administración: sus opciones salen del registro de módulos.
- **Solo toca M4**, mensajes en español y datos ficticios en las pruebas.

## 4. Hallazgos

Ninguno bloqueante.

### Detalles menores

- **Las pruebas simulan Prisma y cubren poco de la falla.** Solo prueban que la falla de la bitácora sube y no confirma el borrado para el cuerpo; no la prueban para la LGAC ni para el integrante, ni la carrera `NO_INTEGRANTE` (alguien lo quitó antes), ni la salida «con id N» cuando el profesor no tiene código. La propia lógica es correcta (apartado 5); faltan las pruebas.
- **Las consecuencias de quitar a un integrante no quedan en la bitácora.** Si era líder, `liderId` pasa a `null`, y se le desvincula de las LGAC del cuerpo, pero el resumen solo dice «Eliminó al integrante…». Quien lea la bitácora no verá que el cuerpo se quedó sin líder. No lo pide el #379; si se quiere, basta agregar «era líder» al texto (la página ya lo sabe: `eraLider`).
- **Si la bitácora falla, la persona ve la pantalla de error.** Igual que Catálogos y reconocimientos; Convocatorias, en cambio, muestra «No se pudo guardar el cambio…» (`NO_SE_GUARDO`). Sigue pendiente que el equipo elija un criterio.
- **Bloque repetido otra vez.** Ya hay una variante en Catálogos, reconocimientos y ahora aquí; una función compartida de «borrar y dejar constancia» evitaría que cambien por separado. No es urgente.
- **La descripción tiene el plan de pruebas sin marcar** (las cinco casillas), no dice qué se probó ni qué no, y no declara que no hay cambios de esquema; el pie «Made with Cursor» sobra. El #379 pide que la descripción lleve `Closes`, y la lleva.
- **La entidad del integrante** se anota como `IntegranteCa` con id `3-4` (cuerpo y profesor). Es una cadena compuesta de ids, sin datos personales, pero no está documentada en la bitácora ni en el helper.

## 5. Pruebas de revisión

Archivo temporal `src/app/cuerpos-academicos/_revision479.test.ts`, borrado después. Reemplaza Prisma por una base en memoria cuyo `$transaction` restaura el estado si algo lanza, y ejecuta las tres acciones de verdad (datos ficticios).

| # | Caso | Resultado |
|---|---|---|
| R1 | Cuerpo: borrado normal; luego, otro con la bitácora fallando | El primero desaparece y deja 1 constancia; el segundo **sigue existiendo** y no suma constancia |
| R2 | LGAC: con la bitácora fallando; luego normal; luego repetido | Tras la falla la LGAC sigue y no hay constancia; el borrado normal la quita y deja 1 constancia; el repetido dice «Esa LGAC ya no existe…» sin duplicar la constancia |
| R3 | Integrante que además es líder, con la bitácora fallando; luego normal | Tras la falla **sigue el integrante y sigue siendo líder** (0 constancias); el borrado normal quita al integrante, deja al cuerpo sin líder y escribe «Eliminó al integrante con código TC01 del cuerpo académico «CA-01».» |

R1 a R3 confirman la propiedad que importa: todo se deshace o nada.

## 6. Lo que no se probó

- **Un borrado real en el navegador** y la constancia en la bitácora de Administración; la descripción del PR tampoco lo declara.
- **El rollback con la base real:** R1 a R3 usan una base en memoria; el comportamiento de `$transaction` interactivo es el que documenta Prisma, pero no lo ejecuté contra Supabase.
- **Los casos con un cuerpo que tiene una LGAC y un líder reales** en la base compartida (con datos de demostración).
- **`npm run build`** local.
- **Límite de esta revisión:** no es una revisión independiente. La aprobación en GitHub debe darla otra persona del equipo (D-006).
