# Revisión del PR #454: alta de reconocimiento SNII en modal (#185, D-214)

Revisión del [PR #454](https://github.com/edelpinovs/PlataformaGestProdCientifica/pull/454) de `Ared11`, rama `feat/M3-D214-snii-modal-alta` → `main`. Lleva `Closes #185`. El alta de reconocimientos SNII pasa del panel fijo a un modal (`ModalAlta`, D-214) que se abre desde el botón «Registrar reconocimiento», y el profesor se elige con el selector con búsqueda (`SelectorProfesor`, D-215) en lugar de la lista desplegable.

| Campo | Valor |
|---|---|
| PR | #454 · issue #185 (`Closes`) |
| Autor | @Ared11 |
| Commit revisado | `fa889cc` |
| Fecha de la revisión | 2026-11-28 |
| Revisó | Claude Code, a petición de @edelpinovs (I1); no es el agente que escribió el cambio, pero la revisión no sustituye la aprobación de una persona |
| Entorno | Local (Windows 10, Node 24), en el commit del PR, con `node_modules` reinstalado desde el lockfile (`npm ci`; ver §2). Sin base real, sin sesión y sin pantallas |
| Resultado | **Aprobable con comentarios.** Cumple el alcance del #185 sin tocar reglas de negocio, permisos ni esquema; falta ver la pantalla en claro, oscuro y celular y probar el teclado |

Esta revisión no sustituye la aprobación de otra persona del equipo (D-006).

## 1. Alcance

| Archivo | Cambio |
|---|---|
| `src/app/reconocimientos/snii/formulario.tsx` | El alta usa `ModalAlta`; los campos se pasan a `FormularioSniiCampos` con `valor()` para conservarlos al fallar |
| `src/app/reconocimientos/snii/formulario-campos.tsx` | `SelectorProfesor` en lugar del `<select>`; asteriscos de obligatorio; `marcarCambiosProfesor` avisa al modal que hubo cambios |
| `src/app/reconocimientos/snii/actions.ts` | Nueva `registrarReconocimientoSniiEnModal` (contrato `EstadoAlta`, sin redirigir); la lógica pasa a `registrarSniiInterno` y la acción anterior la reutiliza |
| `src/app/reconocimientos/snii/page.tsx` | Cabecera con total y botón; se quita el panel «Registrar reconocimiento» |
| Pruebas | `actions.test.ts` (éxito y error con campo y valores) y `avisos-navegador.test.tsx` |

Seis archivos, +119 / −44. No toca `src/lib/`, `src/components/`, `prisma/` ni las reglas de `src/modules/`.

## 2. Verificaciones automáticas

| Verificación | Resultado |
|---|---|
| `npm test` en el commit del PR | Correcto: 159 archivos, **1922 pruebas** |
| `npm run lint`, `npm run typecheck` | Correctos |
| CI de GitHub (`verificar`, incluye `build`) y Vercel | En verde |
| Fusión con `main` | Sin conflictos |
| Pantalla en navegador y teclado | **No los probé** (el PR declara que sí; ver hallazgo 4) |

Nota del entorno: la primera corrida falló porque el `node_modules` local no tenía `.bin` (no es del PR). Se reinstaló con `npm ci`, sin cambios en `package.json` ni en el lockfile.

## 3. Lo que se leyó y está bien

- **Permisos:** la acción nueva empieza con `requireModulo("reconocimientos")`, igual que la anterior.
- **Reglas de negocio intactas:** validación Zod, CVU (confirmación de reemplazo y unicidad), traslape de periodos y resultado oficial siguen en `guardarSnii` sin cambios; el servidor vuelve a comprobar que el profesor existe.
- **Contrato del modal:** devuelve `exito` o `error` con `campo` y `valores`, sin redirigir; `revalidatePath` conserva el listado y el estado de la URL (búsqueda, filtros, orden y página).
- **Datos conservados:** los valores del error vuelven al formulario, incluidas las casillas (`on` / vacío), y el selector recibe el profesor como `valorInicial`.
- **Editar, Eliminar y la paginación** no se tocan.
- **Mensajes:** en español; los de Zod y de `guardarSnii` son los de antes.

## 4. Hallazgos

| # | Gravedad | Hallazgo |
|---|---|---|
| 1 | Menor | **Código sin uso:** `registrarReconocimientoSnii` (la acción anterior, con `EstadoSnii` y `registrado`) ya no la llama la pantalla; solo la usan las pruebas y un doble. Conviene quitarla o dejar una sola acción para no mantener dos caminos |
| 2 | Menor | **Asterisco dentro de la etiqueta del selector:** `etiqueta="Profesor *"` hace que el lector de pantalla lea «asterisco» y que la lista se anuncie como «Opciones de profesor *». El resto de campos sí ocultan el asterisco con `aria-hidden` |
| 3 | Menor | **Mensaje fijo para el profesor:** si el error es del campo `profesorId`, se muestra «Selecciona un profesor.» sin importar el texto que devolvió el servidor |
| 4 | Menor | **Casillas de la descripción mal formadas:** `[x ]` y `[ x]` no son casillas válidas de GitHub, así que no se ven marcadas. Además el PR afirma haber revisado claro, oscuro y celular sin dejar registro de qué se vio |
| 5 | Menor | **Pruebas parciales:** la prueba de permiso («Sin permiso») cubre la acción anterior, no la nueva; tampoco hay prueba de que las casillas (`confirmarCambioCvu`, `enRecursoReconsideracion`) vuelvan como `on` al fallar. La prueba de `avisos-navegador` ahora comprueba `noValidate` leyendo `modal-alta.tsx` en lugar del formulario renderizado |
| 6 | Menor | **Dos contadores:** la cabecera nueva muestra «N registrados» y el panel sigue titulado «Reconocimientos registrados (N)» |
| 7 | Menor | **Sin revisión visual ni de teclado de mi parte** en tema claro, oscuro y celular, ni `npm run build` local (el CI sí lo corrió) |

## 5. Dictamen

**Aprobable con comentarios.** Quien lo apruebe debe abrir `/reconocimientos/snii` en claro, oscuro y celular y comprobar con teclado que el modal se abre, se completa y se cancela, que un error conserva los datos sin cerrar y que un alta correcta cierra y actualiza el listado. Los hallazgos 1 a 6 pueden ir en otro PR. Sin migración: no hay nada que avisar al equipo al integrar.
