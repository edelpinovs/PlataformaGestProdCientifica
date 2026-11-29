# Issue #279: estado del sistema ampliado con el almacenamiento y las fuentes externas

Fecha: 2026-11-28. Primera de las tres piezas que quedaban del #279 (las otras dos: reunir la configuración de fuentes y el escaneo manual por profesor o departamento). Hecha por I1 (`@edelpinovs`) con Claude Code. Solo toca Administración (M8); no cambia el esquema ni agrega dependencias.

## 1. Qué cambia

| Qué | Cambio | Archivos |
|---|---|---|
| Almacenamiento | Fila «Almacenamiento de archivos» en «Servicios»: lista un archivo del bucket privado de convocatorias con la sesión de quien abre la página. Es de solo lectura (no sube ni borra) y usa la política de lectura que ya tienen ADMINISTRADOR y COORDINADOR | `administracion/sistema/page.tsx` |
| Fuentes externas | Panel nuevo «Fuentes externas» con Crossref, OpenAlex y ORCID. Cada una recibe un GET público y liviano, sin claves ni datos, con `Accept: application/json` | `page.tsx`, `modules/administracion/sistema.ts` |
| Qué no se consulta | Scopus y Google Scholar: cada consulta gasta su cuota, y Scopus ya tiene su fila «Clave de Scopus». El panel lo dice | `sistema.ts` |
| Tiempo límite | Todas las comprobaciones corren en paralelo, cada una con su límite: 3 s la base y el almacenamiento (los que ya existían) y 4 s las fuentes, que van por internet. Un fallo o pasar del límite se muestra como «No responde» y la petición se cancela | `sistema.ts` |
| Sin secretos | El detalle dice solo «Respuesta en N ms», «No respondió en N segundos», «Respondió con un error (código N)» o «No se pudo conectar». No se muestra ningún mensaje de librería, ni direcciones ni claves | `sistema.ts` |

Los puntos del #279 que cubre esta pieza: *conexión a Storage y a las fuentes externas, de solo lectura, con límite de tiempo* y *la comprobación de servicios responde «No responde» tras un tiempo límite*.

### Decisiones de diseño

- **Las fuentes se comprueban al abrir la página**, igual que la base. Cuesta tres peticiones por visita, que solo hace quien administra. Si la visita se vuelve frecuente, conviene pasarlas a un botón «Comprobar».
- **Se eligieron las consultas más livianas.** Crossref se comprueba con `/types` y no con `/works?rows=0`, porque esta última tardó entre 1,8 y 2,8 s en la medición del 2026-11-28 y quedaba cerca del límite; `/types` tardó 0,37 s. OpenAlex y ORCID tardaron entre 0,3 y 0,5 s.
- **Que una fuente conteste con error no la marca «sin conexión»:** se marca «No responde» y el detalle dice el código, para distinguir un 503 de que no haya red.

## 2. Pruebas automáticas

| Prueba | Qué comprueba |
|---|---|
| `sistema.test.ts` (módulo, 8 nuevas) | Solo hay tres fuentes públicas, por https y sin parámetros de clave; un 2xx es «responde» y mide el tiempo; cualquier otro código es «no responde» con su código; un fallo no propaga su mensaje; pasado el límite se cancela la petición y se marca como tiempo agotado, sin dejar temporizadores; pide JSON y descarta el cuerpo; el límite es de 4 s; los textos en español |
| `sistema/page.test.tsx` (página, 5 nuevas) | Con todo sano aparecen las filas nuevas; el almacenamiento se comprueba con una lista de un archivo y nada más; un error del almacenamiento se muestra sin el mensaje de la librería; solo se piden tres direcciones públicas, nunca Scopus ni Google Scholar ni claves; una fuente con 503 se marca sin afectar a las demás; una fuente que no contesta hace que la página espere su límite, lo diga y no muestre el mensaje del fallo |
| `npm test` | Correcto: 164 archivos, 1980 pruebas |
| `npm run lint` y `npm run typecheck` | Correctos |
| `npm run build` | **No lo corrí en local** (lo cubre el CI) |

Durante el trabajo, `pauta-visual.test.ts` marcó como color hexadecimal un comentario con «#279» (tres dígitos hexadecimales); se reescribió como «issue 279».

## 3. Revisión visual

Con el arnés de Chrome aislado de `src/app/produccion/` (`probarEnChrome`), con la sesión, la base, Storage y las fuentes como dobles y un 503 simulado en OpenAlex. Se revisaron las capturas en tema claro y en celular de 390 px; el tema oscuro pasó las mismas comprobaciones (están todos los textos y no hay desplazamiento horizontal) y no se examinó a ojo.

| Modo | Resultado |
|---|---|
| Claro (1280 px) | Dos paneles de servicios y fuentes con su etiqueta de estado a la derecha; OpenAlex se ve en rojo con su código |
| Oscuro (1280 px) | Todos los textos presentes, sin desplazamiento horizontal |
| Celular (390 px) | Las etiquetas pasan debajo del texto cuando no caben (filas con descripción larga) y no hay desplazamiento horizontal |

## 4. Lo que no se probó

- **Con la sesión y la base reales.** El almacenamiento y las fuentes se simularon: no se comprobó que la política de Storage deje listar con la sesión de un administrador real ni cuánto tardan desde Vercel.
- **Lo que pasa cuando una fuente real no responde.** El caso se probó con un doble que no contesta y con el límite simulado, no con una caída real.
- **La página completa con `Marco`** (menú lateral y tema): el arnés usa un `Marco` simplificado.
- **`npm run build`** local.
- **Pendientes del #279:** reunir la configuración de fuentes y el escaneo manual por profesor o departamento, que irán en otros PR.
