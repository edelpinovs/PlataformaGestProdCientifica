# Revisión del PR #472: el estado del sistema comprueba el almacenamiento y las fuentes externas (#279)

Revisión del [PR #472](https://github.com/edelpinovs/PlataformaGestProdCientifica/pull/472) de `edelpinovs` (I1, módulo M8 Administración). `Refs #279`: es la primera de las tres piezas que quedaban del issue «Administración: control del escaneo (reintentar, cancelar, lanzar) y fuentes»; no lo cierra.

| Campo | Valor |
|---|---|
| PR | #472 (`Refs #279`) |
| Autor | @edelpinovs (I1), con Claude Code |
| Rama | `feat/M8-279-estado-sistema-ampliado` → `main` |
| Commit revisado | `f1eff7d` (más un commit posterior, de solo documentación, que corrige el conteo de pruebas; ver hallazgo 1), mezclado con `main` (la base coincide con `main`, sin conflictos) |
| Fecha de la revisión | 2026-11-28 |
| Revisó | Claude Code, a petición de @edelpinovs (I1) |
| Entorno | Local (Windows 10, Node 24), en una carpeta aparte (`git worktree`), con el cliente de Prisma generado con una URL ficticia. Sin base de datos propia y sin sesión; las comprobaciones de fuentes externas se probaron contra la red real |
| Dictamen | **Aprobable con comentarios.** El código hace lo que dice, se comporta bien ante una caída, un error y un tiempo agotado reales, y no muestra secretos. Los comentarios son menores; el único hallazgo con consecuencia es una cifra mal contada en la descripción, ya corregida |

**Límite de esta revisión: no es independiente.** El PR lo escribió Claude Code a petición de I1, y la misma herramienta, a petición de la misma persona, lo revisa. La aprobación en GitHub debe darla otra persona del equipo (D-006). Para compensarlo, se probó con la red real lo que las pruebas del PR solo simulan (apartado 5).

## 1. Alcance

| Qué | Cambio | Archivos |
|---|---|---|
| Almacenamiento | Fila «Almacenamiento de archivos»: lista un archivo del bucket privado de convocatorias con la sesión de quien abre la página; solo lectura | `administracion/sistema/page.tsx` |
| Fuentes externas | Panel «Fuentes externas» con Crossref, OpenAlex y ORCID, cada una con un GET público y liviano (`/types`, `works?per-page=1&select=id`, `search/?q=orcid:…&rows=0`), sin claves ni datos | `page.tsx`, `modules/administracion/sistema.ts` |
| Tiempos | Comprobaciones en paralelo: 3 s la base y el almacenamiento, 4 s las fuentes, que se cancelan al pasar el límite | `sistema.ts` |
| Texto | `detalleComprobacion`: «Respuesta en N ms», «No respondió en N segundos», «Respondió con un error (código N)», «No se pudo conectar» | `sistema.ts` |
| Pruebas y registro | 8 pruebas nuevas del módulo, 5 de la página y `docs/pruebas/ISSUE-279-estado-sistema-ampliado.md` | `*.test.ts(x)`, `docs/pruebas/` |

Sin cambios de esquema, migración ni dependencias. No toca archivos de otros módulos: lee `BUCKET` de Convocatorias sin modificarlo.

## 2. Verificaciones automáticas

| Verificación | Resultado |
|---|---|
| `npm test` (PR mezclado con `main`) | Correcto: 164 archivos, 1980 pruebas |
| `npm run lint` | Correcto |
| `npm run typecheck` | Correcto |
| CI de GitHub (`verificar`) y vista previa de Vercel | Correctos sobre `f1eff7d`; sobre el commit posterior de solo documentación, siguen en curso al escribir esto |
| Mezcla con `main` | Sin conflictos |
| Simulacro de mezcla con el #473 (la otra pieza del #279) | Sin conflictos |
| `npm run build` local | **No lo corrí** (lo cubre el CI) |

## 3. Lo que se revisó y está bien

- **Cumple lo que el #279 pide para esta pieza.** Conexión a Storage y a las fuentes externas, de solo lectura, con límite de tiempo, y «No responde» pasado ese tiempo.
- **Solo lectura de verdad.** La comprobación de Storage es un `list("", { limit: 1 })`: no sube, firma ni borra; las fuentes reciben un GET con `Accept: application/json`, sin cuerpo ni parámetros de clave; no se consultan Scopus ni Google Scholar, que gastan cuota.
- **Ningún secreto llega a la pantalla.** El detalle solo puede decir tiempo, código HTTP o «No se pudo conectar». Las pruebas lo comprueban con mensajes de error que traen claves y direcciones ficticias.
- **El tiempo límite es real.** Al pasar `LIMITE_FUENTES_MS` se aborta la petición con `AbortController` y se limpia el temporizador; la página responde en el máximo de las esperas, no en la suma.
- **El permiso se pide antes de consultar nada** (`requireModulo("administracion")`) y la prueba lo comprueba.
- **`fetch` no se cachea.** La guía de esta versión de Next dice que, por omisión, las peticiones no se guardan en caché; la página siempre muestra el estado de ese momento.
- **Una caída no tumba a las demás.** Un 503 en una fuente se marca solo ahí y las otras siguen «Responde».

## 4. Hallazgos

### Hallazgo 1 (bajo, ya corregido): la descripción y el registro contaban una prueba de más

El PR y su registro decían «6 nuevas» pruebas de la página (y 14 en total); son **5** (y 13). Se corrigieron en la descripción del PR y en `docs/pruebas/ISSUE-279-estado-sistema-ampliado.md` (commit posterior). No afecta al código.

### Hallazgo 2 (bajo): un fallo de permisos de Storage se lee como «No se pudo conectar»

Cualquier error de `list` (un permiso denegado por la política, una sesión caducada, el servicio caído) se convierte en la misma excepción y el mismo texto, y la fila añade «Sin él no se pueden cargar resultados oficiales». Si algún día la política dejara de permitir leer al administrador, la fila diría que Storage «no responde» cuando sí responde. La política actual (`resultados_convocatorias_leer`) permite leer a ADMINISTRADOR y COORDINADOR, y la página solo la abre administración, así que hoy no ocurre.

**Qué hacer:** distinguir en el texto el fallo de permisos del de conexión, o comprobar la política con una sesión real antes de integrar (apartado 6).

### Hallazgo 3 (bajo): la página espera a la fuente más lenta

La página se arma cuando terminan todas las comprobaciones. Con una fuente caída, tarda hasta 4 s en mostrarse (el máximo de las esperas). Es lo que pide el #279, pero una fuente externa lenta retrasa toda la pantalla; la propia guía de Next recomienda `<Suspense>` para mostrar el resto mientras llega lo que tarda. No es urgente: solo la abre quien administra.

### Detalles menores

- **Las fuentes se consultan en cada visita.** Tres peticiones por visita, también en vistas previas. Si la pantalla se vuelve frecuente, conviene un botón «Comprobar».
- **Sin correo de contacto en las peticiones.** Crossref y OpenAlex piden identificarse con un `mailto`; esta comprobación no lo envía, como tampoco lo hacía antes ninguna otra. Con tres peticiones por visita no debería importar.
- **La consulta de ORCID usa su registro de ejemplo.** `0000-0002-1825-0097` es el ORCID ficticio que ORCID publica para pruebas, no una persona del centro.
- **Variación del tiempo de Crossref.** `/types` tardó 0,37 s con `curl` y 1,0 s en la prueba con la red real; sigue lejos del límite de 4 s.

## 5. Pruebas de revisión

Archivo temporal `src/modules/administracion/_revision472.test.ts`, borrado después. Llama a `comprobarFuente` contra la red real, desde esta máquina (no desde Vercel).

| # | Caso | Resultado |
|---|---|---|
| R1 | Las tres fuentes reales | Crossref 200 en 1019 ms, OpenAlex 200 en 740 ms, ORCID 200 en 382 ms: las tres «responden» |
| R2 | Un dominio que no existe (`.invalid`) | `responde: false`, `agotado: false`, 102 ms, «No se pudo conectar.» |
| R3 | Una dirección que no contesta (`10.255.255.1`) con límite de 1,5 s | `agotado: true` a los 1511 ms, «No respondió en 1.5 segundos.» (la petición se canceló) |
| R4 | Una ruta inexistente de Crossref | `codigo: 404`, `responde: false`, 98 ms, «Respondió con un error (código 404).» |

R1 a R4 confirman con tráfico real lo que las pruebas del PR simulan con dobles: los cuatro caminos (responde, falla rápido, tiempo agotado y error HTTP) dan el resultado y el texto esperados.

## 6. Lo que no se probó

- **La política de Storage con una sesión de administrador real.** Es la comprobación que más conviene hacer en la vista previa de Vercel antes de integrar (hallazgo 2).
- **Desde Vercel.** Las pruebas con red real salieron de esta máquina; los tiempos y la salida a internet de las funciones pueden ser distintos.
- **La página completa con `Marco`, menú y tema oscuro a ojo.** La revisión visual del PR usó un `Marco` simplificado, y el tema oscuro no se examinó a ojo.
- **`npm run build`** local.
- **Límite de esta revisión:** no es una revisión independiente (ver arriba).
