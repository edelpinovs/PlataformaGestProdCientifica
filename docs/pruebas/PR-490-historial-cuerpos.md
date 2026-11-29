# Revisión del PR #490: historial de altas, bajas y líder de los cuerpos académicos (D-310, #260)

Revisión del [PR #490](https://github.com/edelpinovs/PlataformaGestProdCientifica/pull/490) de `marisleidysvazquez8293-arch` (I4, módulo M4 Cuerpos académicos). `Refs #260`: implementa el alcance acordado en **D-310** (reemplaza a D-252): guardar las altas y bajas de integrantes y los cambios de líder, con la fecha efectiva que indica la persona, quién lo registró y cuándo, en la misma transacción que el cambio, y mostrarlo en el detalle del cuerpo. **Incluye una tabla nueva y su migración.**

| Campo | Valor |
|---|---|
| PR | #490 (`Refs #260`) |
| Autora | @marisleidysvazquez8293-arch (I4) |
| Rama | `feat/M4-D-310-historial-ca` → `main` |
| Commit revisado | `e47a5ce`, mezclado con `main` (la base coincide con `main`, sin conflictos) |
| Fecha de la revisión | 2026-11-29 |
| Revisó | Claude Code, a petición de @edelpinovs (I1) |
| Entorno | Local (Windows 10, Node 24), en una carpeta aparte (`git worktree`), con el cliente de Prisma generado con una URL ficticia. Sin base de datos, sin aplicar la migración y sin sesión |
| Dictamen | **Solicitar cambios (ligeros).** La tabla, la migración, las reglas y las cuatro acciones están bien hechas y la migración es aditiva y compatible con `main`. Pero la fecha por omisión («hoy») se calcula en UTC: después de las 18:00 de la Ciudad de México el historial anota el día siguiente, y como las entradas no se pueden corregir, el error queda para siempre (hallazgo 1). Es un arreglo pequeño; el resto son comentarios |

**Límite de esta revisión:** la hace un agente a petición de I1. No sustituye la aprobación de una persona del equipo (D-006). La descripción pide además que **I1 confirme la tabla antes de integrar**: el apartado 4 resume lo que se revisó para facilitarlo, pero la confirmación es de I1.

## 1. Alcance

| Qué | Cambio | Archivos |
|---|---|---|
| Tabla nueva | `HistorialCa` con `cuerpoId` (`ON DELETE CASCADE`), `tipo` (`ALTA_INTEGRANTE`, `BAJA_INTEGRANTE`, `CAMBIO_LIDER`), `profesorId` y `liderAnteriorId` opcionales, `fechaEfectiva` (`DATE`), `registradoEn`, `actorId` y `actorCorreo`; índice por cuerpo y fecha; RLS habilitado | `prisma/schema.prisma`, `prisma/migrations/20261129175121_historial_ca/migration.sql` |
| Reglas puras | `revisarFechaEfectiva` (vacío = hoy; rechaza una fecha imposible o futura, en español), `entradaAlta`, `entradaBaja`, `entradaCambioLider`, `entradasDeEdicion` y `textoHistorial` | `modules/cuerpos-academicos/historial.ts` y su prueba |
| Acciones | `asignarIntegrante`, `cambiarIntegrante`, `quitarIntegrante` y `guardarLider` escriben su entrada en la misma transacción (editar es una baja y un alta; quitar o reemplazar a un líder suma «cambio de líder» a sin líder) | `cuerpos-academicos/[id]/actions.ts` |
| Pantalla | Campo opcional «Fecha del cambio» en el alta, la edición, la baja y el líder, y panel «Historial» cronológico en el detalle | `[id]/formulario.tsx`, `fila.tsx`, `page.tsx` |
| Otros | `historialCa` y `historialCaComoLider` en `SIN_USO_PROFESOR` del limpiador de profesores importados | `scripts/lib/cargar-profesores.ts` |

**No cambia** el nivel de consolidación, la vigencia ni las LGAC, que D-310 deja fuera. La migración no se aplicó (D-275).

## 2. Verificaciones automáticas

| Verificación | Resultado |
|---|---|
| `npm test` (PR mezclado con `main`) | Correcto: 170 archivos, 2037 pruebas (coincide con el PR) |
| `npm run lint` | Correcto |
| `npm run typecheck` | Correcto |
| CI de GitHub (`verificar`, que además corre `npm run build`) y vista previa de Vercel | Correctos (`verificar` en 1 min 44 s) |
| Mezcla con `main` | Sin conflictos; GitHub la marca `MERGEABLE` |
| `npx prisma migrate status` o la migración contra la base | **No lo corrí**: no hay base en este equipo y no se debe aplicar antes de que I1 confirme la tabla |
| `npm run build` local | **No lo corrí** (lo cubre el CI) |

## 3. Lo que se revisó y está bien

- **Cumple D-310 y la propuesta del #260.** Se guardan las altas, las bajas y los cambios de líder; la fecha efectiva la indica la persona (hoy si la deja vacía) y se registra quién y cuándo; cada entrada se escribe junto con el cambio; se ve en el detalle en orden cronológico.
- **La migración es aditiva y compatible con `main`.** Solo crea un enum, una tabla, un índice y tres llaves foráneas, y activa RLS como las demás tablas nuevas: no borra, renombra ni convierte nada. Los campos de la migración coinciden con los del esquema.
- **La falla del historial no deja el cambio a medias.** Las cuatro acciones escriben el cambio y su entrada en una transacción; si el historial falla, el error sube y no se confirma ni se redirige (R6). Una fecha futura se rechaza antes de abrir la transacción (R3).
- **Las entradas son las esperadas** (R2, R4, R5): quitar al líder da una baja y un «cambio de líder» a sin líder; editar al líder da baja, alta y «cambio de líder» a sin líder; designar a otro líder da un solo cambio con el líder anterior; designar al que ya es líder no escribe nada.
- **El texto es entendible.** Una persona que ya no está en el directorio sale como «una persona que ya no está en el directorio» y el cambio de líder dice «De X a Y» o «sin líder».
- **Los permisos no cambian** (`requireModulo` primero) y las acciones conservan sus mensajes de error y los casos de carrera.
- **Reglas del equipo.** Solo toca M4 (más una línea del limpiador de importación), mensajes en español, funciones puras con su prueba, datos ficticios y sin dependencias nuevas.

## 4. Hallazgos

### Hallazgo 1 (medio): «hoy» se calcula en UTC y, de noche, el historial anota el día siguiente

`hoyUtc()` toma la fecha del reloj en UTC y `revisarFechaEfectiva` la usa tanto para la fecha por omisión como para decidir que una fecha «es futura». México va seis horas detrás de UTC: desde las 18:00 de la Ciudad de México el día UTC ya es el siguiente. Probé con las 20:00 del 29 de noviembre (R1):

- con el campo vacío, la fecha efectiva queda **2026-11-30**, un día adelantada;
- escribir el 30 de noviembre, que en México es mañana, **se acepta** como «no futura».

Como el historial no tiene Editar ni Eliminar, esa fecha no se puede corregir. Es el mismo problema que ya se señaló en `inicioDelDiaUtc` (Reportes).

**Qué hacer:** calcular «hoy» en la zona horaria de México. Ya existe `hoyMexico()` en `src/modules/produccion/fechas-escaneo.ts` (da la fecha en `America/Mexico_City`); conviene reutilizarla o moverla a un lugar compartido (sería un cambio fuera de M4) y agregar una prueba con una hora de la noche, como R1.

### Hallazgo 2 (bajo): la tabla se puede quedar con la migración sin aplicar y las páginas dejan de abrir

El detalle de cualquier cuerpo ahora consulta `historial`. Si el PR se integra y la migración aún no se aplicó (la descripción dice «después de integrar», por D-275), el despliegue de `main` falla en esa pantalla hasta que se ejecute `npm run db:migrar`. Pero D-275 permite aplicar **antes** de integrar una migración que solo agrega una tabla, porque `main` actual no la usa: para esta migración ese orden evita la ventana sin riesgo.

**Qué hacer:** aplicarla antes de integrar (con la confirmación de I1) o, si se prefiere después, hacerlo inmediatamente tras integrar y avisar al equipo en el mismo momento. La descripción ya dice que no está aplicada y por qué es compatible.

### Hallazgo 3 (bajo): la guarda de borrado de Profesores no sabe del historial

El limpiador de profesores importados sí lo sabe (`SIN_USO_PROFESOR` en `scripts/`), pero la guarda de `src/app/profesores/actions.ts` no suma `historialCa` ni `historialCaComoLider`. Un profesor que dejó un cuerpo y solo aparece en el historial se puede eliminar y sus entradas quedan con el profesor en `NULL` (la llave foránea es `SET NULL`); el panel muestra «una persona que ya no está en el directorio», y se pierde quién fue. El script y la pantalla quedan con criterios distintos, y la regla de AGENTS.md para relaciones opcionales pide poner la condición dentro del borrado. Es módulo de Profesores (M2).

**Qué hacer:** decidir con M2: o bloquear el borrado con una nueva condición y su mensaje (y sumar el conteo al detalle), o dejar el `SET NULL` a propósito y anotarlo en D-310.

### Hallazgo 4 (bajo): las pruebas cubren solo el alta

`actions.test.ts` prueba que `asignarIntegrante` escribe la entrada, rechaza la fecha futura y no confirma si el historial falla; no prueba las entradas de quitar, editar ni designar líder (se comprobaron con R2, R4 y R5, y funcionan) ni la fecha futura en esos formularios (R3). Las reglas puras sí tienen su prueba.

### Detalles menores

- **La hora del registro se muestra con «UTC» fijo** (`… el 2026-11-29 20:41 UTC`) y la fecha en ISO, mientras que otras pantallas (el historial de búsquedas de Producción) dicen «horas del centro de México». Conviene unificar.
- **El panel muestra el correo de quien registró** el cambio. Es lo que pide D-310 («quién lo registró») y lo ven quienes ya tienen el módulo, pero es un dato personal visible en una pantalla, a diferencia de la bitácora de auditoría.
- **El historial se borra con el cuerpo.** `ON DELETE CASCADE` hace que, al eliminar un cuerpo que ya no tiene integrantes ni LGAC, se pierda su historial. La bitácora de auditoría (#479) deja constancia del borrado, pero no del historial. Es coherente con la regla actual de borrado y se puede dejar así; conviene decidirlo explícitamente.
- **`guardarLider` con el mismo líder** ya no revalida la ruta (devuelve el mensaje antes); no cambia nada visible.
- **La descripción** deja sin marcar la confirmación de la tabla, la migración y la revisión en el navegador (correctamente: no se hicieron) y conserva el pie «Made with Cursor».

## 5. Pruebas de revisión

Archivo temporal `src/app/cuerpos-academicos/[id]/_revision490.test.ts`, borrado después. Usa dobles de Prisma con el mismo estilo de las pruebas del PR (el `$transaction` ejecuta la función con el mismo doble) y llama a las acciones reales con datos ficticios.

| # | Caso | Resultado |
|---|---|---|
| R1 | `revisarFechaEfectiva` con el campo vacío a las 20:00 del 29 de noviembre en México (02:00 UTC del 30) | Fecha efectiva **2026-11-30**; escribir 30 de noviembre se acepta → hallazgo 1 |
| R2 | Quitar al integrante que es líder | `BAJA_INTEGRANTE` y `CAMBIO_LIDER` a sin líder (líder anterior = ese profesor) |
| R3 | Quitar con fecha 2999-01-01 | Error «La fecha del cambio no puede ser posterior a hoy.» en el campo de fecha y ninguna transacción |
| R4 | Editar al líder por otro profesor | `BAJA_INTEGRANTE`, `ALTA_INTEGRANTE` y `CAMBIO_LIDER` a sin líder |
| R5 | Designar a otro líder; designar al que ya lo es | Un `CAMBIO_LIDER` (6, anterior 4); el segundo caso no escribe historial |
| R6 | El historial falla al quitar | El error sube; no hay redirección ni revalidación |

R2, R4 y R5 corresponden a funcionalidad que las pruebas del PR no cubren; los tres casos dan el resultado esperado.

## 6. Lo que no se probó

- **La migración contra la base**: no hay base en este equipo y no se aplicó. El SQL se revisó a mano contra el esquema; no se ejecutó `prisma migrate status` ni `prisma migrate diff`.
- **El rollback con la base real** (las pruebas usan dobles; el comportamiento de la transacción interactiva es el que documenta Prisma).
- **La pantalla** del panel «Historial» y de los campos de fecha en claro, oscuro y celular, y el flujo con sesión: alta, baja, edición y líder.
- **`npm run build`** local.
- **Límite de esta revisión:** no es una revisión independiente. La aprobación en GitHub debe darla otra persona del equipo (D-006), y la confirmación de la tabla la debe dar I1.

## 7. Seguimiento (2026-11-29): cambios aplicados

Por petición de @edelpinovs (I1), con Claude Code, se atendieron los hallazgos y se empujó `bf974fd` a la rama del PR, con `main` mezclado. Falta que I1 confirme la tabla y la aprobación de otra persona (D-006), que no sea quien aplicó los cambios.

| Hallazgo | Qué se hizo |
|---|---|
| 1 (medio): «hoy» en UTC | La fecha por omisión y el rechazo de fecha futura usan el día de Ciudad de México (`hoyDeMexico`, sobre `hoyMexico()` de `produccion/fechas-escaneo`, función pura de solo lectura). Con el reloj a las 20:00 de México el campo vacío anota el 29 y el 30 se rechaza |
| 2 (bajo): ventana de la migración | La descripción dice que, al solo agregar una tabla, se puede aplicar antes de integrar (D-275) y conviene hacerlo. **No se aplicó**: falta la confirmación de la tabla |
| 3 (bajo): Profesores y el historial | No se tocó la guarda de M2. Se anotó en el esquema y en la descripción que el `SET NULL` del profesor es a propósito; bloquear ese borrado sería un cambio aparte, de M2 |
| 4 (bajo): pruebas solo del alta | 10 pruebas nuevas en las acciones (quitar con y sin líder, editar, designar líder, fecha futura en los tres formularios, falla del historial al quitar y la fecha de la noche) y 5 en el módulo |
| Menores | La hora del registro se muestra en hora de México y la fecha como dd/mm/aaaa; el `CASCADE` del cuerpo y el correo visible quedan anotados como a propósito; la descripción ya no lleva «Made with Cursor» |

**Comprobación de la prueba clave:** la prueba de la acción con el reloj a las 20:00 de México falla sin el arreglo (anotaba el 30 de noviembre), lo comprobé revirtiendo el cambio de `actions.ts`.

**Verificación:** `npm test` (171 archivos, 2059 pruebas), `npm run lint`, `npm run typecheck` y `npx prisma validate` en verde sobre el PR mezclado con `main`. **No se probó:** el CI de `bf974fd` al escribir esto, la migración contra la base, la pantalla con sesión y `npm run build` local.

**Dictamen tras los cambios: Aprobable con comentarios**, a falta del resultado del CI y de la confirmación de la tabla por I1. Quedan abiertos: la decisión de M2 sobre el borrado de profesores con historial, la pantalla con sesión en claro, oscuro y celular, y aplicar la migración.

**Límite:** los cambios los aplicó I1 con un agente y esta nota la escribe el mismo agente: no es una revisión independiente.
