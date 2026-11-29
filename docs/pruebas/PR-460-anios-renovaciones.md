# Revisión del PR #460: años acumulados y renovaciones de SNII y PRODEP (#250)

Revisión del [PR #460](https://github.com/edelpinovs/PlataformaGestProdCientifica/pull/460) de `Ared11` (I3, módulo M3). Cierra [#250](https://github.com/edelpinovs/PlataformaGestProdCientifica/issues/250): calcular y mostrar, por profesor, los años totales en el SNII y en el Perfil Deseable PRODEP y cuántas veces se ha renovado cada uno, sumando los periodos aunque se hayan interrumpido y sin contar dos veces los tramos solapados.

| Campo | Valor |
|---|---|
| PR | #460 (`Closes #250`) |
| Autor | @Ared11 (I3) |
| Rama | `feat/M3-250-anios-renovaciones` → `main` |
| Commit revisado | `bf325a1`, mezclado con `main` en `1a5cbc7` (el PR quedó atrás: GitHub lo marca `CONFLICTING`) |
| Fecha de la revisión | 2026-11-28 |
| Revisó | Claude Code, a petición de @edelpinovs (I1) |
| Entorno | Local (Windows 10, Node 24), en una carpeta aparte (`git worktree`), con el cliente de Prisma generado con una URL ficticia. Sin base de datos, sin `next dev` y sin sesión |
| Dictamen | **Solicitar cambios (ligeros).** El cálculo es correcto y está bien probado, pero el PR no se puede integrar como está: tiene un conflicto con `main` y, resuelto como lo hace Git, **no compila** (consulta de Prisma con claves repetidas) y rompe el historial del #456 |

**Límite de esta revisión:** la hace un agente a petición de I1. No sustituye la aprobación de una persona del equipo (D-006).

## 1. Alcance

| Qué | Cambio | Archivos |
|---|---|---|
| Cálculo puro | `calcularAcumuladosProfesor`: por programa, suma los días únicos de los periodos con resultado `APROBADO`, fusiona los solapados y contiguos, los convierte a años con 365,2425 días y dos decimales, y cuenta las renovaciones aprobadas | `reconocimientos/acumulados.ts` y `acumulados.test.ts` |
| Lectura del detalle | `leerDetalleProfesor` agrega `inicio`, `fin`, `resultado` y el tipo de cada reconocimiento a su consulta y devuelve `acumuladosReconocimientos` | `profesores/actions.ts` y `actions.test.ts` |
| Pantalla | Sección «Años acumulados y renovaciones» en el detalle del profesor, con cuatro líneas: años y renovaciones de SNII y de PRODEP | `profesores/page.tsx` |

Sin cambios de esquema, migración ni dependencias.

## 2. Verificaciones automáticas

| Verificación | Resultado |
|---|---|
| CI de GitHub (`verificar`) y vista previa de Vercel | Correctos, **sobre la rama sin mezclar** |
| Mezcla con `main` | **Conflicto** en `src/app/profesores/actions.ts` (las importaciones). Lo resolví conservando las dos |
| `npm test` (con ese conflicto resuelto) | Correcto: 161 archivos, 1943 pruebas (las pruebas simulan Prisma, por eso no ven el problema siguiente) |
| `npm run lint` | Correcto |
| `npm run typecheck` (con ese conflicto resuelto) | **Falla**: `TS1117` ×2 (`actions.ts:329` y `:332`, propiedades repetidas) y `TS2345` ×2 (`actions.ts:374` y `:375`, el historial pierde `id` y `nivel`) |
| `npm run typecheck` y `npm test` con la consulta duplicada eliminada | Correcto: 1943 pruebas y sin errores de tipos |
| `npm run build` local | **No lo corrí** (lo cubre el CI) |

## 3. Lo que se revisó y está bien

- **El cálculo es correcto** en todos los casos que probé (apartado 5): un año de 365 y de 366 días da 1; seis años seguidos dan 6; periodos contiguos se unen; un hueco de un día se respeta; un periodo contenido en otro no suma de nuevo; los no aprobados no cuentan ni como tiempo ni como renovación; un periodo con `fin` anterior a `inicio` se ignora en lugar de dar números negativos.
- **Cumple el #250 en la parte de la regla.** Función pura en `src/modules/reconocimientos/` con prueba de periodos interrumpidos, solapados, sin registros y un solo periodo, y solo cuentan los aprobados.
- **Días en UTC y sin horas.** `diaUtc` normaliza antes de contar, así que una fecha guardada a medianoche UTC no cambia de día.
- **La acción sigue protegida.** `leerDetalleProfesor` conserva `requireModulo("profesores")`.
- **Datos ficticios y mensajes en español** en las pruebas.

## 4. Hallazgos

### Hallazgo 1 (alto): en `main` el PR choca con el #456 y, mezclado, no compila ni conserva el historial

El #456 (historial de renovaciones, ya integrado) y este PR agregan, cada uno, su propia selección `reconocimientosSnii` y `reconocimientosProdep` a la consulta de `leerDetalleProfesor`. Git solo marca conflicto en las importaciones: las dos consultas quedan en el mismo objeto con claves repetidas. TypeScript lo rechaza (`TS1117`) y, aunque el código se ejecutara, la segunda clave sustituye a la primera, de modo que `ordenarPeriodosSnii` y `ordenarPeriodosProdep` recibirían filas sin `id` ni `nivel` (`TS2345`): el historial del #456 se rompería. El CI del PR no lo detecta porque corrió antes de que el #456 llegara a `main`.

**Qué hacer:** actualizar la rama con `main` y **borrar la consulta repetida del PR**: la del #456 ya trae todo lo que el cálculo necesita (`inicio`, `fin`, `resultado`, `tipoParticipacion`, `tipoSolicitud`). Lo comprobé: sin esa consulta duplicada, `npm run typecheck` pasa y `npm test` da 1943 pruebas.

### Hallazgo 2 (medio): la sección nueva se arma en la página y toca el módulo de Profesores sin el visto bueno

El detalle del profesor ya se arma en `seccionesDetalleProfesor` (`src/modules/profesores/profesores-detalle.ts`, con su prueba), y el #456 agregó ahí el historial. Este PR, en cambio, agrega la sección dentro de `page.tsx`, con el formato de los números repetido cuatro veces en la pantalla, y extiende el tipo de `leerDetalleProfesor` con un tipo local. Así la presentación de los acumulados no tiene prueba. Además cambia `page.tsx`, `actions.ts` y `actions.test.ts` de Profesores (M2, @dpfuentes92); el propio PR dice que «queda pendiente el visto bueno del responsable del módulo de Profesores», pero no hay constancia de que se haya pedido.

**Qué hacer:** que `DatosDetalleProfesor` lleve los acumulados y que `seccionesDetalleProfesor` genere la sección, con una prueba de sus textos, como hizo el #456; y que @dpfuentes92 confirme en el PR o en el chat.

### Hallazgo 3 (bajo): «1 años»

Las etiquetas se arman como `${número} años`. Con un año exacto la pantalla dice «1 años» (R2: `0 años`, `1 años`, `1.5 años`, `2 años`). Debe decir «1 año». Un acumulado menor de medio día (un periodo de un solo día) se redondea a «0 años».

**Qué hacer:** una función que dé «1 año» y «N años», con su prueba, dentro del módulo (junto con el hallazgo 2).

### Hallazgo 4 (bajo): las decisiones de «aprobado» y «en reconsideración» no coinciden con el resto del sistema

El #250 pide que solo cuenten los periodos con resultado aprobado, y el PR lo cumple: «en reconsideración» no suma años ni renovaciones. Pero en el reporte de vigencias, en el estatus de SNII y PRODEP y en Calidad de datos, `cuentaParaSemaforo` trata `EN_RECONSIDERACION` como vigente. Una persona cuyo SNII aparece «Vigente» en el listado puede ver «0 años» si su único periodo está en reconsideración.

**Qué hacer:** no cambia el código. Anotarlo en el PR o en `DECISIONES.md` para que la Coordinación sepa que «años acumulados» es más estricto que «vigente», o confirmar que el cliente lo quiere así.

### Detalles menores

- **La descripción del PR tiene las casillas mal escritas** (`[x ]`, `[ x]`), que GitHub no dibuja como marcadas, y afirma «pantalla revisada en tema claro, oscuro y celular» sin evidencia. No pude ver la pantalla.
- **La prueba de `leerDetalleProfesor`** comprueba que el resultado trae los acumulados, pero con un solo periodo por programa; no cubre la mezcla de aprobados y no aprobados en la lectura real (la cubre el módulo).
- **«Renovaciones» cuenta periodos aprobados de renovación, aunque se solapen.** Dos periodos aprobados de renovación solapados cuentan 2 renovaciones y 1,42 años (R1), como dice el #250: se suman los periodos, no los tramos.

## 5. Pruebas de revisión

Archivo temporal `src/modules/reconocimientos/_revision460.test.ts`, borrado después. Llama a `calcularAcumuladosProfesor` con datos ficticios.

| # | Caso | Años y renovaciones |
|---|---|---|
| R1 | Un año de 365 días (2021) | 1 año, 0 renovaciones |
| R1 | Un año de 366 días (2020) | 1 año |
| R1 | Seis años seguidos (2019 a 2024) | 6 años |
| R1 | 2020 y 2021 contiguos | 2 años (se unen) |
| R1 | Hueco de un día entre dos periodos | 1 año (suma los dos, sin el hueco) |
| R1 | `fin` anterior a `inicio` | 0 años (se ignora) |
| R1 | Un solo día | 0 años (redondeo) |
| R1 | Un periodo dentro de otro, con renovación | 3 años, 1 renovación |
| R1 | Dos renovaciones solapadas | 1,42 años, 2 renovaciones |
| R1 | Solo no aprobados | 0 años, 0 renovaciones |
| R1 | Un aprobado y una reconsideración sobre el mismo año | 1 año, 0 renovaciones |
| R2 | Etiquetas con 0, 1, 1,5, 2 y 0,33 años | «0 años», «1 años», «1.5 años», «2 años», «0.33 años» → hallazgo 3 |
| R3 | `typecheck` tras mezclar con `main` | Falla (hallazgo 1); pasa al borrar la consulta repetida |

## 6. Lo que no se probó

- **La pantalla.** No abrí el detalle de un profesor ni vi la sección en tema claro, oscuro y celular, que el #250 pide.
- **Con datos reales** ni con la base: las pruebas de `leerDetalleProfesor` simulan Prisma, y no se ejecutó la consulta de la sección con filas reales.
- **`npm run build`** local.
- **Límite de esta revisión:** no es una revisión independiente. La aprobación en GitHub debe darla otra persona del equipo (D-006).

## 7. Seguimiento (2026-11-28): cambios aplicados

Por petición de @edelpinovs (I1), con Claude Code, se atendieron los hallazgos y se empujó `920fecf` a la rama del PR, con `main` mezclado. Falta la aprobación de otra persona (D-006) y el visto bueno de @dpfuentes92 (M2).

| Hallazgo | Qué se hizo |
|---|---|
| 1 (alto): choque con el #456 | Se borró la consulta repetida de `leerDetalleProfesor`; el cálculo usa la del #456. `typecheck` vuelve a pasar y el historial conserva `id` y `nivel` |
| 2 (medio): sección armada en la página | `page.tsx` quedó igual que en `main`. `DatosDetalleProfesor` lleva `acumulados` y `seccionesDetalleProfesor` genera la sección, con prueba de sus textos. `leerDetalleProfesor` ya no usa un tipo local |
| 3 (bajo): «1 años» | `textoAnios` («0 años», «1 año», «1.5 años», «0.33 años») con su prueba. `es-MX` usa el punto decimal |
| 4 (bajo): reconsideración | Sin cambio de código; el criterio se explica en la descripción del PR para que la Coordinación lo confirme |
| Menores | Descripción reescrita con las casillas bien marcadas y la pantalla declarada sin revisar |

**Verificación:** `npm test` (161 archivos, 1945 pruebas), `npm run lint` y `npm run typecheck` en verde sobre el PR mezclado con `main`. **No se probó:** la pantalla en el navegador, la consulta con datos reales y `npm run build` local (lo cubre el CI; al momento de escribir esto, `verificar` seguía corriendo sobre `920fecf`).

**Dictamen tras los cambios: Aprobable con comentarios**, a falta del resultado del CI de `920fecf`. Quedan abiertos: la revisión visual en claro, oscuro y celular; el visto bueno de M2; y confirmar con la Coordinación que «en reconsideración» no cuente.

**Límite:** los cambios los aplicó I1 con un agente y esta nota la escribe el mismo agente: no es una revisión independiente.
