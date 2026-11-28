# Revisión del PR #468: alta de reconocimiento PRODEP en modal (#457, D-214)

Revisión del [PR #468](https://github.com/edelpinovs/PlataformaGestProdCientifica/pull/468) de `Ared11`, rama `feat/M3-D214-prodep-modal-alta` → `main`. Lleva `Closes #457`. El alta de Perfiles Deseables PRODEP pasa del panel fijo a un modal (`ModalAlta`, D-214) y el profesor se elige con el selector con búsqueda (`SelectorProfesor`, D-215), igual que en SNII (PR #454, ya integrado).

| Campo | Valor |
|---|---|
| PR | #468 · issue #457 (`Closes`) |
| Autor | @Ared11 |
| Commit revisado | `3da8e70` |
| Fecha de la revisión | 2026-11-28 |
| Revisó | Claude Code, a petición de @edelpinovs (I1); no es el agente que escribió el cambio, pero la revisión no sustituye la aprobación de una persona |
| Entorno | Local (Windows 10, Node 24), en el commit del PR. Sin base real, sin sesión y sin pantallas |
| Resultado | **Aprobable con comentarios.** Cumple el alcance del #457 sin tocar reglas de negocio, permisos ni esquema; el cambio en Editar que declara el autor merece una decisión y falta ver la pantalla |

Esta revisión no sustituye la aprobación de otra persona del equipo (D-006).

## 1. Alcance

| Archivo | Cambio |
|---|---|
| `src/app/reconocimientos/prodep/formulario.tsx` | El alta usa `ModalAlta`, con la nota de Tiempo Completo en su descripción |
| `src/app/reconocimientos/prodep/formulario-campos.tsx` | `SelectorProfesor` en lugar del `<select>`; asteriscos de obligatorio; `marcarCambiosProfesor` avisa al modal que hubo cambios |
| `src/app/reconocimientos/prodep/actions.ts` | Nueva `registrarReconocimientoProdepEnModal` (contrato `EstadoAlta`, sin redirigir); la lógica pasa a `registrarProdepInterno`, que reutiliza la acción anterior |
| `src/app/reconocimientos/prodep/page.tsx` | Cabecera con total y botón; se quita el panel «Registrar reconocimiento» |
| Pruebas | `prodep/actions.test.ts` (éxito, error con campo y valores, sin permiso) y `avisos-navegador.test.tsx` |

Seis archivos, +103 / −40. No toca `src/lib/`, `src/components/`, `prisma/` ni las reglas de `src/modules/`.

## 2. Verificaciones automáticas

| Verificación | Resultado |
|---|---|
| `npm test` en el commit del PR | Correcto: 163 archivos, **1963 pruebas** |
| `npm run lint`, `npm run typecheck` | Correctos |
| CI de GitHub (`verificar`, incluye `build`) y Vercel | En verde |
| Fusión con `main` | Sin conflictos |
| Pantalla, teclado y alta que guarda | **No los probé.** El autor declara haber revisado con teclado, claro, oscuro y celular (375 px), y no haber probado un alta que sí guarde |

## 3. Criterios del #457

| Criterio | Resultado |
|---|---|
| Alta en `ModalAlta` desde «Registrar reconocimiento» | Cumple en el código; teclado no verificado por mí |
| Nota «Solo se admiten profesores con contratación de Tiempo Completo» | Cumple (descripción del modal) |
| Sin profesores elegibles: `EstadoVacio` | Cumple (se conserva el mensaje anterior) |
| `requireModulo("reconocimientos")`, Zod y mensajes en español; `exito` o `error` con `campo` y `valores`, sin redirigir | Cumple (acción nueva con `requireModulo`; la validación y los mensajes son los de `registrarProdepInterno`) |
| Un error conserva los datos; un alta correcta cierra y conserva la URL | Cumple en el código (sin `redirect`; `valores` se devuelven; `revalidatePath` ya estaba) |
| RF-010 y RF-011, Editar y Eliminar y la paginación siguen | Las reglas no se tocan (`guardarProdep` intacto) y sus pruebas pasan; **Editar cambia de aspecto** (hallazgo 1) |
| Pruebas actualizadas | Cumple |
| Sin cambios de reglas, permisos ni esquema | Cumple |
| Claro, oscuro y celular, y resultado de `build` | Declarado en la descripción; el `build` del CI pasa |

## 4. Hallazgos

| # | Gravedad | Hallazgo |
|---|---|---|
| 1 | Media | **Editar cambia, y el autor lo declara:** los campos son compartidos, así que el formulario de edición también usa `SelectorProfesor`. Un registro viejo cuyo profesor hoy es de Asignatura ya no muestra « · Asignatura» y el selector lo muestra como «Profesor con identificador N» si no está en las opciones; el servidor lo sigue rechazando. No rompe nada, pero conviene que quien apruebe pruebe Editar con un registro así y decida si basta con la nota de la descripción |
| 2 | Menor | **Asterisco dentro de la etiqueta del selector:** `etiqueta="Profesor de Tiempo Completo *"` hace que el lector de pantalla lea «asterisco» (mismo hallazgo que en el #454, donde ya se copió el patrón) |
| 3 | Menor | **Dos acciones de alta:** `registrarReconocimientoProdep` ya no la llama la pantalla y solo la usan las pruebas de reglas de negocio; la nueva se prueba solo en éxito, error y permiso. Si se quita la antigua, hay que mover esas pruebas a la nueva |
| 4 | Menor | **Mensaje fijo para el profesor:** si el campo en error es `profesorId`, el selector muestra «Selecciona un profesor de Tiempo Completo.» sin importar el texto del servidor |
| 5 | Menor | **Sin revisión visual ni de teclado de mi parte** en tema claro, oscuro y celular, ni un alta que guarde. El autor no probó el guardado para no escribir en la base compartida; quien apruebe puede hacerlo con un profesor `DEMO…` y borrar el registro desde su fila |
| 6 | Menor | **Dos contadores:** la cabecera muestra «N registrados» y el panel sigue titulado «Reconocimientos registrados (N)» (igual que en el #454) |

## 5. Dictamen

**Aprobable con comentarios.** Quien lo apruebe debe abrir `/reconocimientos/prodep` en claro, oscuro y celular, comprobar con teclado que el modal se abre, se completa y se cancela, que un error conserva los datos sin cerrar, hacer un alta con un profesor `DEMO…` (y borrarla), y probar Editar con un registro de un profesor de Asignatura. Los hallazgos 2 a 4 y 6 pueden ir en otro PR junto con los del #454. Sin migración: no hay nada que avisar al equipo al integrar.
