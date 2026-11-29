# Revisión del PR #480: Cuerpos académicos abre en modal el alta del cuerpo, del integrante y de la LGAC (#186)

Revisión del [PR #480](https://github.com/edelpinovs/PlataformaGestProdCientifica/pull/480) de `marisleidysvazquez8293-arch`, responsable del módulo de Cuerpos académicos. Cierra [#186](https://github.com/edelpinovs/PlataformaGestProdCientifica/issues/186) (D-214, D-215).

| Campo | Valor |
|---|---|
| PR | #480 (`Closes #186`) |
| Autora | @marisleidysvazquez8293-arch |
| Rama | `feat/M4-D-214-altas-modal` → `main` |
| Commits revisados | `48d3eb7` (primera revisión, 2026-11-29). **Segunda revisión:** `a4be881`, con `main` mezclado en `a53454c`; va 2 commits detrás y se mezcla sin conflictos |
| Fecha de la revisión | 2026-11-29 (primera y segunda) |
| Revisó | @edelpinovs (I1), con Claude Code |
| Entorno | Local (Windows 10, Node 24), en una carpeta aparte (`git worktree`), con `main` mezclado. Sin base de datos y sin `next dev` |
| Resultado | **Segunda revisión: aprobable con comentarios.** Los tres hallazgos de la primera quedaron atendidos: hay pruebas de las tres acciones (hallazgo 1), el primer integrante solo se elige entre quienes tienen PRODEP vigente (hallazgo 2) y la rama está al día, con el plan de pruebas marcado (hallazgo 3). Queda pendiente la revisión en el navegador, que nadie pudo hacer porque pide sesión. *Primera revisión: solicitar cambios (menores).* |

## 1. Alcance

| Archivo | Cambio |
|---|---|
| `cuerpos-academicos/actions.ts` | `registrarCuerpo` devuelve `EstadoAlta` (`exito` o `error` con `campo` y `valores`), sin redirigir |
| `cuerpos-academicos/formulario.tsx` y `page.tsx` | `RegistrarCuerpo` con `ModalAlta`. El panel de alta se reemplaza por el contador «N registrados» y el botón, como en Profesores y Catálogos |
| `[id]/actions.ts` | `asignarIntegrante` y `registrarLgac` devuelven `EstadoAlta`. Las reglas (tiempo completo, activo, PRODEP del primero, último PRODEP vigente) no cambian |
| `[id]/formulario.tsx` | `RegistrarIntegrante` con `ModalAlta` y `SelectorProfesor` en lugar de una lista agrupada por PRODEP |
| `[id]/formulario-lgac.tsx` | `RegistrarLgac` con `ModalAlta`; conserva los integrantes marcados tras un error |
| `[id]/page.tsx` | Cada panel junta el botón de alta con su listado: «Integrantes (N)» y «LGAC (N)» |
| `docs/diseno/PAUTA_VISUAL.md` | Agrega Cuerpos académicos a las pantallas que ya usan `ModalAlta` |

Sin cambios de esquema, migración ni dependencias. No modifica `src/components/`: usa `ModalAlta` y `SelectorProfesor` tal como están. El piloto de Profesores (D-216) ya está integrado, así que el issue no estaba bloqueado.

## 2. Verificaciones automáticas

| Verificación | Resultado |
|---|---|
| `npm test` (PR mezclado con `main`) | Correcto: 165 archivos, 2005 pruebas. **Ninguna es de este PR** |
| `npm run lint` | Correcto |
| `npm run typecheck` | Correcto |
| `npm run build` | Correcto |
| CI de GitHub (`verificar`) y vista previa de Vercel | Correctos, pero sobre una base 66 commits más vieja |

## 3. Lo que se revisó y está bien

- **El contrato de `ModalAlta`.** Las tres acciones conservan `requireModulo("cuerpos-academicos")`, Zod y sus mensajes en español. Devuelven `exito` o `error` con `campo` y `valores` y no redirigen. El modal se cierra solo con `exito` y conserva la URL con `router.refresh()`.
- **Las reglas de negocio no cambian.** El servidor sigue rechazando a quien no es de tiempo completo, no está activo o ya es integrante, y sigue exigiendo PRODEP vigente al primero.
- **Los valores se conservan tras un error,** también los integrantes marcados de la LGAC: se lee el campo repetido como lista.
- **Editar, Eliminar y Líder** no se tocan: siguen con `FilaEditable` y sus formularios.
- **Pauta visual.** El encabezado con el contador y el botón es el mismo de Profesores y Catálogos. El aviso «Nadie en el directorio tiene Perfil Deseable PRODEP vigente» se conserva, ahora fuera del modal.

## 4. Hallazgos

### Hallazgo 1 (medio): el PR no trae pruebas

Cambia lo que devuelven tres Server Actions y quita sus redirecciones, pero no agrega ni ajusta ninguna prueba. El módulo tampoco tenía pruebas de estas acciones, así que ninguna prueba nota el cambio. El CI pasa sin probar nada de lo nuevo.

Profesores y Catálogos, que hicieron la misma migración, sí las tienen (`profesores/actions.test.ts`, `catalogos/grados/actions.test.ts`).

**Qué hacer:** agregar `cuerpos-academicos/actions.test.ts` y `[id]/actions.test.ts` con dobles de Prisma, siguiendo el ejemplo de Catálogos. Que comprueben:

- que el permiso se pide antes que nada;
- `exito` con su mensaje y sin `redirect`;
- un error de validación con `campo` y `valores` en español;
- clave o integrante duplicado (`P2002`);
- en la LGAC, que varios `profesorIds` vuelven como lista.

### Hallazgo 2 (medio): al elegir el primer integrante ya no se ve quién tiene PRODEP vigente

Antes, la lista separaba a los candidatos en «con PRODEP vigente» y «sin PRODEP» (`OpcionesProfesor` y `agruparCandidatos`). `SelectorProfesor` solo busca por nombre, apellidos y código, así que esa pista desaparece en el alta. La edición de la fila sí la conserva.

Como el primer integrante **debe** tener PRODEP vigente, ahora la persona elige a ciegas y se entera al guardar. La regla sigue protegida en el servidor, pero la pantalla da un paso atrás.

**Qué hacer (una de dos):**

- Si el cuerpo no tiene integrantes, pasar al selector solo los candidatos con PRODEP vigente, y explicarlo en la descripción del modal.
- O mostrar la marca «PRODEP vigente» en cada opción. Esto requiere que `SelectorProfesor` acepte un detalle por opción, es decir, un cambio en `src/components/` que primero hay que acordar.

La primera opción no toca piezas compartidas.

### Hallazgo 3 (medio): plan de pruebas sin hacer y rama atrasada

- Las seis casillas del plan de pruebas están sin marcar. El #186 pide «Claro, oscuro y celular revisados (o declarado qué no se pudo ver)» y «el resultado de `npm run build`». El PR no declara ninguno de los dos.
- La rama va 66 commits detrás de `main`. Se mezcla sin conflictos y, con `main` mezclado, pasan las pruebas y el build. Pero el CI y la vista previa corrieron sobre la base vieja.

**Qué hacer:**

- Actualizar con `main`.
- Probar en la vista previa: alta de cuerpo, integrante y LGAC; Escape y cancelar con cambios; un error que conserva los datos; claro, oscuro y celular.
- Anotar el resultado en el PR.

### Detalles menores

- **El aviso de éxito en el detalle no aplica.** Tras un alta, `ModalAlta` agrega «El registro puede quedar fuera de esta vista por la búsqueda, los filtros o la página actual.». Tiene sentido en el listado, pero el detalle del cuerpo no tiene búsqueda ni paginación. El texto es de la pieza compartida; si molesta, se ajusta en `src/components/` con acuerdo.
- **`candidatos` del detalle** ahora solo sirve para decidir el aviso de PRODEP. Se puede simplificar a un `some`.
- **El commit no cita el requisito** (RF-012, RF-013 y RF-015). La descripción del PR usa encabezados en inglés (*Summary*, *Test plan*) y termina con «Made with Cursor».
- **`PAUTA_VISUAL.md`** cambia una línea de estado. Es correcto, solo conviene saberlo, porque es un documento común.

## 5. Segunda revisión (commit `a4be881`)

### Qué cambió

| Archivo | Cambio |
|---|---|
| `cuerpos-academicos/actions.test.ts` (nuevo, 5 pruebas) | `registrarCuerpo`: permiso primero, éxito sin `redirect`, error con `campo` y `valores` en español, clave repetida y `P2002` |
| `[id]/actions.test.ts` (nuevo, 7 pruebas) | `asignarIntegrante` y `registrarLgac`: permiso primero, éxito sin `redirect`, error con `campo` y `valores`, integrante repetido (`P2002`), LGAC con varios integrantes (y uno repetido), LGAC sin integrantes y con nombre repetido |
| `[id]/page.tsx` y `[id]/formulario.tsx` | Si el cuerpo no tiene integrantes, el selector recibe solo a quienes tienen PRODEP vigente y el modal lo explica. Si nadie lo tiene, se muestra el aviso en lugar del botón |
| Descripción del PR | En español, con el plan de pruebas marcado. Declara que la revisión visual no se pudo hacer porque la vista pide sesión |

### Verificaciones

| Verificación | Resultado |
|---|---|
| `npm test` (PR mezclado con `main`) | Correcto: 168 archivos, 2025 pruebas; las de `src/app/cuerpos-academicos` son 20 en 3 archivos |
| `npm run lint` | Correcto |
| `npm run typecheck` | Correcto |
| `npm run build` | Correcto |
| CI de GitHub (`verificar`) y vista previa de Vercel | Correctos |

### Estado de los hallazgos

| Hallazgo | Estado |
|---|---|
| 1. Sin pruebas | **Atendido.** Las 12 pruebas nuevas cubren lo que se pidió. Las pruebas comprueban que no se llama a `redirect`, así que fallarían si se volviera a redirigir. Usan solo datos ficticios |
| 2. PRODEP al elegir el primer integrante | **Atendido** con la opción que no toca `src/components/`. El filtro usa `tieneProdepActivo`, la misma regla del servidor, y el servidor la sigue comprobando |
| 3. Plan de pruebas y rama atrasada | **Atendido en parte.** La rama está al día y el plan declara pruebas, lint, typecheck y build. **La revisión en claro, oscuro y celular sigue sin hacerse:** la autora la declara como no hecha |

### Detalles que siguen

- **El filtro del primer integrante vive en la página.** No tiene prueba propia, porque no está en una función pura. Es una línea y usa `tieneProdepActivo`, que ya tiene prueba. Se puede dejar así.
- **El aviso de éxito de `ModalAlta` en el detalle** sigue hablando de búsqueda, filtros y página. No cambió, porque es de la pieza compartida.
- **Qué falta antes de integrar:** que una persona con sesión revise en la vista previa el alta de los tres registros, Escape, cancelar con cambios, un error que conserve los datos y el primer integrante solo con PRODEP, en claro, oscuro y celular. Si lo hace quien aprueba, que lo anote en el PR.

## 6. Lo que no se probó

- **El navegador.** Ni en la primera ni en la segunda revisión abrí las pantallas: el alta, el teclado, Escape, el foco ni los tres temas. Para verlas hace falta sesión, y no escribo contraseñas. La autora tampoco pudo, y lo declara.
- **La base real.** No registré cuerpos, integrantes ni LGAC.
- **Límite de esta revisión:** el revisor (I1) es otra persona que la autora. La revisión la hizo un agente, así que la aprobación en GitHub queda a cargo de I1 (D-006).
