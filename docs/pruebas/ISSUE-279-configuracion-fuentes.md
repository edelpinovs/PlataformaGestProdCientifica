# Issue #279: configuración de las fuentes reunida en el control del escaneo (solo lectura)

Fecha: 2026-11-28. Segunda de las tres piezas que quedaban del #279 (la primera es el estado del sistema con Storage y fuentes externas, PR #472; la tercera, el escaneo manual por profesor o departamento). Hecha por I1 (`@edelpinovs`) con Claude Code. Solo toca Administración (M8); no cambia el esquema ni agrega dependencias.

## 1. Qué pedía el issue y qué se hizo

El #279 dice: «Reunir la configuración de fuentes que hoy está en `produccion/configuracion` (Scopus y las demás) sin duplicar lógica». En el hilo del issue, I1 e I6 (dueño de Producción) ya habían acordado el punto 5: **`/produccion/configuracion` (solo `ADMINISTRADOR`) no se mueve; el panel solo la enlaza; por ahora no se agregan más fuentes.**

Por eso esta pieza **no mueve ni copia** la pantalla de Scopus (ni sus acciones, ni su formulario). Reúne en Administración lo que sí faltaba: ver de un vistazo **qué fuente necesita clave y si la tiene**, porque hoy solo Scopus tiene una pantalla y la falta de clave de las demás se descubre cuando un escaneo falla con `NO_API_KEY`.

| Qué | Cambio | Archivos |
|---|---|---|
| Panel «Configuración de las fuentes» | Una fila por fuente con su estado: ORCID «No necesita clave»; OpenAlex y Crossref «Opcional, sin configurar» o «Configurada» (clave de OpenAlex, correo de contacto de Crossref u OpenAlex); Scopus «Configurada» o «Sin configurar» con su origen; Google Scholar «Configurada» o «Sin configurar» según haya clave de SerpAPI | `administracion/escaneo/page.tsx` |
| Función pura | `configuracionDeFuentes` recibe solo si cada valor existe (booleanos), nunca el valor de una clave ni de una variable de entorno | `modules/administracion/escaneo.ts` |
| Scopus | Sigue leyendo `estadoConfiguracionScopus` de Producción, sin duplicarlo; si falla la lectura dice «No se pudo comprobar» en lugar de «Sin configurar». «Configurar Scopus» sigue enlazando a `/produccion/configuracion` | `page.tsx` |
| Panel «Acciones» | El panel «Fuentes y acciones» se divide: la línea de Scopus pasa al panel nuevo y los enlaces quedan en «Acciones» | `page.tsx` |

## 2. Pruebas automáticas

| Prueba | Qué comprueba |
|---|---|
| `escaneo.test.ts` (módulo, 7 nuevas) | Una fila por fuente en el orden de Producción; Scopus y Google Scholar sin clave quedan «sin configurar» y dicen dónde se pone; con clave quedan configuradas y Scopus dice su origen; OpenAlex y Crossref sin clave son «opcionales», no una falta; si no se pudo leer Scopus no se da por sin configurar; los textos en español; el resultado no contiene valores de claves |
| `escaneo/page.test.tsx` (página, 6 nuevas, archivo nuevo) | Aparece una fila por fuente con su estado; con las variables puestas dice que existen y **no muestra sus valores** (claves y correo ficticios); un correo con solo espacios cuenta como no configurado; si falla la lectura de Scopus la página sigue sin mostrar el error; sigue enlazando a «Configurar Scopus»; exige el permiso antes de consultar |
| `npm test` | Correcto: 165 archivos, 1980 pruebas |
| `npm run lint` y `npm run typecheck` | Correctos |
| `npm run build` | **No lo corrí en local** (lo cubre el CI) |

## 3. Revisión visual

Con el arnés de Chrome aislado de `src/app/produccion/` (`probarEnChrome`), con la sesión, la base, Producción y el `Marco` como dobles y variables de entorno ficticias (correo de contacto puesto; sin clave de SerpAPI ni de OpenAlex). Se revisaron las tres capturas, desplazadas hasta el panel nuevo.

| Modo | Resultado |
|---|---|
| Claro (1280 px) | Una fila por fuente, con la etiqueta de estado a la derecha: verde en «Configurada», ámbar en «Sin configurar» y texto gris para «No necesita clave» y «Opcional, sin configurar» |
| Oscuro (1280 px) | Los mismos colores con sus variantes oscuras, legibles |
| Celular (390 px) | Las etiquetas pasan debajo de la descripción cuando no caben; sin desplazamiento horizontal |

La prueba comprueba además que el correo de contacto ficticio **no aparece** en la pantalla.

## 4. Lo que no se probó

- **Con las variables reales del servidor** y la base real: las variables y la lectura de Scopus fueron dobles. En Vercel, «sin configurar» de Google Scholar depende de que `SERPAPI_API_KEY` exista en ese entorno.
- **La página completa con `Marco`** (menú lateral y tema): el arnés usa un `Marco` simplificado.
- **`npm run build`** local.
- **Pendiente del #279:** el escaneo manual por profesor o departamento, en otro PR.

## 5. Decisión que conviene conocer

La etiqueta «Opcional, sin configurar» para OpenAlex y Crossref sale de leer el código de los conectores (`openalex.ts` solo usa `OPENALEX_API_KEY` si existe; `crossref.ts` agrega `mailto` solo si hay correo): no son una falta. Si el equipo quiere exigir alguna de ellas, es un cambio de una línea en `configuracionDeFuentes`.
