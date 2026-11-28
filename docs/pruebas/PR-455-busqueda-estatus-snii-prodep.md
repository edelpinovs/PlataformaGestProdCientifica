# Revisión del PR #455: búsqueda libre en SNII y PRODEP (#247)

Revisión del [PR #455](https://github.com/edelpinovs/PlataformaGestProdCientifica/pull/455) de `Ared11` (I3, módulo M3). Cierra [#247](https://github.com/edelpinovs/PlataformaGestProdCientifica/issues/247), «SNII y PRODEP: habilitar búsqueda con texto libre», que se ordenó coordinar con el #111.

| Campo | Valor |
|---|---|
| PR | #455 (`Closes #247`) |
| Autor | @Ared11 (I3) |
| Rama | `feat/M3-247-busqueda-libre-snii-prodep` → `main` |
| Commit revisado | `9e262fd`; la base del PR coincide con `main`, sin conflictos |
| Fecha de la revisión | 2026-11-28 |
| Revisó | Claude Code, a petición de @edelpinovs (I1) |
| Entorno | Local (Windows 10, Node 24), en una carpeta aparte (`git worktree`) con sus propias dependencias (`npm ci`) y el cliente de Prisma generado con una URL ficticia. Sin base de datos, sin `next dev` y sin sesión |
| Resultado | **Solicitar cambios (ligeros).** El código compila y pasa todo, pero el PR trae, sin decirlo, la migración del alta SNII a modal que ya hace el #454 (mismo autor, mismos archivos, otra implementación), y su descripción no corresponde a lo que cambia. Aunque el #455 se integre primero, el #454 queda con conflictos, y al revés |

**Límite de esta revisión:** la hace un agente a petición de I1. No sustituye la aprobación de una persona del equipo (D-006).

## 1. Alcance

Lo que dice la descripción del PR: «habilita la búsqueda con texto libre en los listados de SNII y PRODEP junto con paginación y orden… conservando el alta de SNII en modal (#185)». Lo que cambia el diff:

| Qué | Cambio | Archivos |
|---|---|---|
| Búsqueda por estatus visible | `estatusEnBusqueda`: escribir «Por vencer», «Vencido», «Vigente» o «Sin vigencia» encuentra los registros con ese estatus. SNII y PRODEP agregan esos criterios al `OR` de la búsqueda | `reconocimientos/estatus.ts`, `snii-listado.ts`, `prodep.ts` y sus pruebas |
| Marca de agua | Los cuadros de búsqueda mencionan estatus (y, en SNII, participación y resultado) | `snii/page.tsx`, `prodep/page.tsx` |
| **Alta de SNII en modal** | `FormularioSnii` pasa a `ModalAlta`; `registrarReconocimientoSnii` devuelve `EstadoAlta` con `exito` en lugar de `registrado`; los campos leen sus valores del modal; la página muestra solo el botón | `snii/formulario.tsx`, `formulario-campos.tsx`, `actions.ts`, `page.tsx`, `actions.test.ts`, `avisos-navegador.test.tsx` |

La paginación, el orden y la búsqueda libre ya existen desde el #433 (SNII), el #435 (estatus) y el #441 (nombre completo). Sin cambios de esquema, migración ni dependencias.

## 2. Verificaciones automáticas

| Verificación | Resultado |
|---|---|
| `npm test` (PR mezclado con `main`) | Correcto: 159 archivos, 1923 pruebas |
| `npm run lint` | Correcto |
| `npm run typecheck` | Correcto |
| CI de GitHub (`verificar`) y vista previa de Vercel | Correctos |
| Mezcla con `main` | Sin conflictos |
| Simulacro: integrar el #454 después del #455 | **Conflictos** en `formulario.tsx`, `formulario-campos.tsx` y `page.tsx` (hallazgo 1) |
| Simulacro: integrar el #456 después del #455 | Sin conflictos (el #456 solo agrega un salto de línea en `formulario.tsx`) |
| `npm run build` local | **No lo corrí** (lo cubre el CI) |

## 3. Lo que se revisó y está bien

- **La búsqueda por estatus hace lo que pide el hallazgo 1 de la revisión del #435.** «Por vencer» devuelve `fin` dentro de la ventana y resultado `APROBADO` o `EN_RECONSIDERACION`; «Sin vigencia» devuelve `NO_APROBADO`, que es exactamente lo que `estatusReconocimiento` deja sin vigencia. Reutiliza `condicionEstatus`, así que la búsqueda y el filtro de estatus no pueden discrepar.
- **El alta devuelve éxito confirmado.** `registrarReconocimientoSnii` sigue empezando con `requireModulo("reconocimientos")`, valida con Zod, conserva el CVU y el traslape, devuelve el error con `valoresAlta` para conservar lo capturado y solo devuelve `exito` tras guardar. La prueba nueva lo comprueba.
- **El formulario del modal sigue sin aviso nativo.** `ModalAlta` ya trae `noValidate` y la prueba de Profesores lo vigila; la de SNII comprueba que el botón exista y que no haya `<form>` hasta abrirlo.
- **Mensajes en español y datos ficticios** en las pruebas nuevas.

## 4. Hallazgos

### Hallazgo 1 (alto): el PR incluye la migración del alta SNII a modal que ya hace el #454, y chocan

El #185 («Reconocimientos: alta de SNII en modal (D-214)») lo atiende el [PR #454](https://github.com/edelpinovs/PlataformaGestProdCientifica/pull/454) (`Closes #185`, mismo autor). El #455 reescribe los mismos archivos (`formulario.tsx`, `formulario-campos.tsx`, `actions.ts`, `page.tsx`, `actions.test.ts`, `avisos-navegador.test.tsx`) con una implementación distinta:

| | #454 | #455 |
|---|---|---|
| Acción del modal | Nueva, `registrarReconocimientoSniiEnModal` (conserva la anterior) | Cambia `registrarReconocimientoSnii` |
| Campos | Reciben `valores` ya armados y `marcarCambiosProfesor` | Reciben `valor()` del modal y no marcan cambios |
| Cierra | #185 | #247 |

La descripción del #455 no dice que migra el alta; dice «conservando el alta de SNII en modal (#185)», como si ya estuviera integrado. No lo está. Quien integre uno hace imposible integrar el otro sin resolver conflictos (lo simulé: tres archivos en conflicto), y quien revise el #455 por su descripción no sabrá que está aprobando también la migración del #185, que además no figura en su `Closes`.

**Qué hacer:** dejar la migración solo en el #454, quitar de este PR los archivos de `snii/formulario*.tsx`, `snii/actions*.ts`, `snii/page.tsx` y `avisos-navegador.test.tsx`, y que el #455 contenga solo la búsqueda por estatus; o, si se prefiere la versión del #455, cerrar el #454 y poner `Closes #185` aquí. Que el equipo decida cuál implementación vale, porque difieren en el contrato del modal.

### Hallazgo 2 (medio): la descripción no corresponde a lo que cambia

El PR dice que «habilita» búsqueda, paginación y orden, y que mantiene la validación en la URL con Zod: todo eso ya estaba. Lo nuevo es la búsqueda por estatus y la migración al modal, que no se mencionan. La lista de comprobación tiene `[x ]` con un espacio, que GitHub no dibuja como marcada, y no dice si se vio el modal en claro, oscuro y celular (el #247 lo pide).

**Qué hacer:** reescribir la descripción con lo que cambia (la búsqueda por estatus y, si se queda, el modal), decir qué puntos del #247 ya cubrían el #433, el #435 y el #441, y marcar bien la lista.

### Hallazgo 3 (bajo): la búsqueda por estatus es demasiado amplia con textos cortos y usa claves internas

`estatusEnBusqueda` compara el texto con la etiqueta visible **y** con la clave interna (`VERDE`, `AMARILLO`, `ROJO`). Resultado (R1):

| Se escribe | Estatus que entran en el `OR` |
|---|---|
| `e` o `n` | Los tres, más «Sin vigencia» → casi todos los registros |
| `ven` | Por vencer y Vencido |
| `vig` | Vigente y «Sin vigencia» |
| `a` | Por vencer (por la clave `AMARILLO`, que nadie ve en pantalla) |
| `rojo`, `verde`, `amarillo` | Los estatus de ese color |

Una persona que busca a un profesor con apellido Venegas o Vigil recibe además todos los registros por vencer o vigentes. Y el criterio de aceptación del #247, «buscan en cualquier campo que *muestran*», no incluye las claves internas.

**Qué hacer:** comparar solo con la etiqueta visible (quitar la clave interna) y pedir que coincida la etiqueta completa o una palabra de al menos tres letras; o exigir la etiqueta exacta («por vencer», «vencido», «vigente», «sin vigencia»).

### Hallazgo 4 (bajo): el alta sigue con un `<select>` de profesores y dice «campos marcados con *» sin asteriscos

D-215 y el #185 piden `SelectorProfesor` (con búsqueda) para elegir al profesor; el alta usa un `<select>` simple, que con los 122 profesores cargados es una lista larga. Además, la descripción del modal dice «Los campos marcados con * son obligatorios», pero ninguna etiqueta de `formulario-campos.tsx` lleva asterisco (Profesores sí: `Nombres *`). Ambas cosas ya existían o vienen del #454; se anotan aquí porque este PR las vuelve a escribir.

### Detalles menores

- **Lógica repetida.** El mismo bloque de tres líneas (`estatusEnBusqueda` + dos `for`/`if`) está en `snii-listado.ts` y en `prodep.ts`. Una función compartida en `estatus.ts` evitaría que uno cambie sin el otro.
- **Las pruebas de la búsqueda** comprueban que el `OR` contiene el criterio, no a quién devuelve; para «Por vencer» y «Sin vigencia» basta, pero no cubren las búsquedas cortas del hallazgo 3.
- **La prueba de avisos del navegador** para el alta SNII ahora solo comprueba el texto del botón y que no haya `<form>`; el `noValidate` lo cubre la prueba de Profesores sobre `modal-alta.tsx`.

## 5. Pruebas de revisión

Archivo temporal `src/modules/reconocimientos/_revision455.test.ts`, borrado después. Llama a `estatusEnBusqueda` con distintos textos.

| # | Texto | Estatus y «sin vigencia» que entran |
|---|---|---|
| R1 | `e`, `n` | Verde, Amarillo, Rojo y sin vigencia |
| R1 | `ven` | Amarillo y Rojo |
| R1 | `vig` | Verde y sin vigencia |
| R1 | `a` | Amarillo (por la clave interna) y sin vigencia |
| R1 | `por vencer`, `vencido`, `Vigente` | Solo el esperado |
| R1 | `ana`, `sin vigencia extra` | Ninguno |

## 6. Lo que no se probó

- **El navegador.** No abrí el modal de alta de SNII ni vi los dos listados en tema claro, oscuro y celular. El PR tampoco lo declara con claridad.
- **La búsqueda con datos reales** ni el rendimiento del `OR` con más criterios.
- **Qué implementación del modal es la correcta:** #454 y #455 no se probaron una contra otra en pantalla.
- **`npm run build`** local.
- **Límite de esta revisión:** no es una revisión independiente. La aprobación en GitHub debe darla otra persona del equipo (D-006).

## 7. Seguimiento (2026-11-28): cambios aplicados

Por petición de @edelpinovs (I1), con Claude Code, se atendieron los hallazgos y se empujó `1e1381d` a la rama del PR (después de mezclar `origin/main`, que ya traía el #454). El dictamen pasa a **Aprobable**; falta la aprobación de otra persona (D-006).

| Hallazgo | Qué se hizo |
|---|---|
| 1 (alto): modal duplicado con el #454 | Se restauraron `snii/formulario.tsx`, `formulario-campos.tsx`, `actions.ts`, `actions.test.ts`, `page.tsx` y `avisos-navegador.test.tsx` a su versión anterior. El modal es del #454, ya integrado; con la mezcla, el diff contra `main` son 8 archivos, todos de la búsqueda por estatus |
| 2 (medio): descripción | Reescrita (título y cuerpo) con lo que cambia y lo que ya existía, y con la lista de comprobación bien marcada |
| 3 (bajo): búsqueda amplia | `criteriosEstatusBusqueda` compara solo con la etiqueta visible y exige tres letras. Pruebas nuevas en `estatus.test.ts`: «e», «n» y «ve» no agregan nada; «venegas», «vigil», «vencedor» y «sinaloa» tampoco; las claves `verde`, `amarillo` y `rojo` no coinciden |
| 4 (bajo): `<select>` y asteriscos | Eran del modal; pasan al #454 / #185 |
| Menores | Bloque repetido unificado en `criteriosEstatusBusqueda`. Se conservó «código» en la marca de agua de SNII |

**Decisión de diseño:** con tres letras, «ven» o «vig» siguen trayendo por vencer, vencido, vigente y sin vigencia, porque son el comienzo de esas etiquetas; un apellido completo ya no.

**Verificación:** `npm test` (159 archivos, 1933 pruebas), `npm run lint` y `npm run typecheck` en verde sobre el PR mezclado con `main`. **No se probó:** las pantallas en el navegador y `npm run build` local (lo cubre el CI).

## 8. Segunda revisión (2026-11-28): ¿es aprobable?

Revisión del estado actual del PR, `1e1381d` (cuatro commits: el original de @Ared11 y tres de I1 con Claude Code). Se mezcló con `main` en una carpeta aparte y se volvió a probar.

| Verificación | Resultado |
|---|---|
| `npm test` | Correcto: 159 archivos, 1933 pruebas |
| `npm run lint` | Correcto |
| `npm run typecheck` | Correcto |
| CI de GitHub (`verificar`) y vista previa de Vercel | Correctos sobre `1e1381d` |
| Mezcla con `main` | Sin conflictos; el diff contra `main` son 8 archivos, todos de la búsqueda por estatus y dos marcas de agua |
| Simulacro con el #456 y con el #460 (los otros PR abiertos de M3) | Sin conflictos |
| `npm run build` local | **No lo corrí** (lo cubre el CI) |

**Lo que se comprobó**

- **El modal salió del PR.** Ya no toca `snii/formulario*.tsx`, `snii/actions*.ts` ni `avisos-navegador.test.tsx`; el modal es el del #454, integrado. No quedan dos implementaciones.
- **La búsqueda por estatus hace lo que dice.** `criteriosEstatusBusqueda` compara solo con la etiqueta visible, pide tres letras y reutiliza `condicionEstatus`; SNII y PRODEP la usan con una sola línea. Sus pruebas cubren las cuatro etiquetas, las claves internas, los textos cortos y los apellidos completos.
- **Los hallazgos 1 a 3 y los menores quedan atendidos** (apartado 7). El hallazgo 4 era del modal y pasa al #454 / #185.
- **Cumple lo que pide el #247**, salvo la revisión visual: ambos listados buscan en lo que muestran, incluido el estatus; el estado vive en la URL y se valida con Zod; las columnas y los campos de búsqueda están declarados en `src/modules/reconocimientos/` con su prueba; solo datos ficticios.

**Prueba de revisión (R2).** Archivo temporal, borrado después. `criteriosEstatusBusqueda` con fragmentos de tres letras o más:

| Texto | Criterios que agrega |
|---|---|
| `por`, `ent`, `ido`, `cer`, `sin` | 1 (Por vencer, Vigente, Vencido, Por vencer y Sin vigencia, respectivamente) |
| `vig`, `ven`, `gen` | 2 |
| `ver`, `portillo`, `clemente`, `lopez` | 0 |

**Dictamen: Aprobable con comentarios.** No encontré nada que impida integrarlo. Quedan tres comentarios, ninguno bloqueante:

1. **Un fragmento de tres letras sigue trayendo un estatus** (`por`, `ent`, `gen`). Es lo esperado cuando se escribe el comienzo de «Por vencer», «Vigente» o «Sin vigencia», pero también ocurre al teclear las tres primeras letras de un apellido (por ejemplo «Por…» antes de terminar «Porras»). Con el apellido completo desaparece. Se anotó como decisión de diseño; si molesta, basta subir el mínimo o exigir la etiqueta exacta.
2. **Falta la revisión visual** en tema claro, oscuro y celular, que el #247 pide. Cambian dos marcas de agua que ahora son largas («Profesor, código, CVU, nivel, participación, resultado, estatus o fecha») y se pueden cortar en celular; no se vio.
3. **La aprobación debe darla otra persona** (D-006). Tres de los cuatro commits son de I1 con un agente, así que quien apruebe no debería ser I1 y conviene que sea alguien distinto del autor original, como pide el #248 con I3 (@Ared11) para este tema.

**Límite de esta revisión:** la hace un agente a petición de @edelpinovs (I1), la misma persona que aplicó los cambios con otro agente. No es una revisión independiente.
