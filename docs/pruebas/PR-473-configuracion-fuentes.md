# Revisión del PR #473: la configuración de las fuentes se reúne en el control del escaneo (#279)

Revisión del [PR #473](https://github.com/edelpinovs/PlataformaGestProdCientifica/pull/473) de `edelpinovs` (I1, responsable de Administración). Referencia [#279](https://github.com/edelpinovs/PlataformaGestProdCientifica/issues/279) sin cerrarlo: es la segunda de las tres piezas que quedan.

| Campo | Valor |
|---|---|
| PR | #473 (`Refs #279`) |
| Autor | @edelpinovs (I1) |
| Rama | `feat/M8-279-configuracion-fuentes` → `main` |
| Commit revisado | `83e7a66`. Va 4 commits detrás de `main`, sin conflictos |
| Fecha de la revisión | 2026-11-28 |
| Revisó | Claude Code, a pedido de I1 |
| Entorno | Local (Windows 10, Node 24), en una carpeta aparte (`git worktree`), con `main` mezclado. Sin base de datos y sin `next dev` |
| Resultado | **Aprobable con comentarios.** El panel solo muestra si cada clave existe, nunca su valor, y no duplica la configuración de Scopus. Un detalle: Crossref puede salir «Configurada» con una variable que su búsqueda principal no usa (hallazgo 1). **Falta la aprobación de otra persona del equipo:** el autor es I1 y la revisión la hizo el mismo agente con que se escribió (D-006) |

## 1. Alcance

| Archivo | Cambio |
|---|---|
| `src/modules/administracion/escaneo.ts` | `configuracionDeFuentes` arma una fila por fuente con su estado: `configurada`, `sin-configurar`, `opcional`, `sin-clave` o `no-comprobada`. Recibe solo booleanos y el estado de Scopus |
| `src/app/administracion/escaneo/page.tsx` | Panel «Configuración de las fuentes». El panel «Fuentes y acciones» pasa a llamarse «Acciones», y la línea de Scopus se mueve al panel nuevo |
| `escaneo.test.ts` (7 nuevas) y `escaneo/page.test.tsx` (nuevo, 6) | Estados por fuente; «opcional» no cuenta como falta; los valores ficticios no aparecen en pantalla; la lectura de Scopus que falla; el permiso antes de consultar |
| `docs/pruebas/ISSUE-279-configuracion-fuentes.md` | Registro de lo que probó el autor (no es un dictamen) |

Sin cambios de esquema, migración ni dependencias. No toca `src/app/produccion/`: importa `estadoConfiguracionScopus` y enlaza a `/produccion/configuracion`, como se acordó con I6 en el hilo del #279 (punto 5).

## 2. Verificaciones automáticas

| Verificación | Resultado |
|---|---|
| `npm test` (PR mezclado con `main`) | Correcto: 165 archivos, 1993 pruebas |
| `npm run lint` | Correcto |
| `npm run typecheck` | Correcto |
| `npm run build` | Correcto (el autor no lo había corrido en local) |
| CI de GitHub (`verificar`) y vista previa de Vercel | Correctos |

## 3. Lo que se revisó y está bien

- **Nunca expone valores.** La página convierte cada variable en un booleano (`existe`) antes de pasarla a la función, y la función no recibe cadenas. La prueba de página pone claves y un correo ficticios y comprueba que no aparecen. Respeta la regla de secretos de AGENTS.md.
- **Las variables existen en el código.** Comparé con los conectores: `SERPAPI_API_KEY` (`google-scholar.ts`), `OPENALEX_API_KEY` (`openalex.ts`), `CROSSREF_MAILTO` y `OPENALEX_EMAIL` (`crossref.ts`). Scopus sigue usando `estadoConfiguracionScopus`, que ya considera `SCOPUS_API_KEY` y la clave guardada.
- **«No se pudo comprobar» en lugar de «Sin configurar».** Si falla la lectura de Scopus, no se da por faltante una clave que podría estar puesta.
- **Sin duplicar ni mover Scopus.** La pantalla y sus acciones se quedan en Producción, solo `ADMINISTRADOR`. Administración solo las enlaza, como se acordó.
- **Permisos.** La página sigue empezando con `requireModulo("administracion")` (solo `ADMINISTRADOR`), y la prueba comprueba que se llama antes de consultar.
- **Pauta visual.** Usa `Panel`, `EtiquetaEstado` y colores con nombre. Los estados que no son falta («No necesita clave», «Opcional») van como texto gris y no como etiqueta de aviso.

## 4. Hallazgos

### Hallazgo 1 (bajo): Crossref puede decir «Configurada» sin que su búsqueda principal use el correo

La página marca Crossref como configurada si existe `CROSSREF_MAILTO` **o** `OPENALEX_EMAIL`. Pero las dos rutas de Crossref no leen lo mismo:

- `conectores/crossref.ts:96` (consulta por DOI): `CROSSREF_MAILTO || OPENALEX_EMAIL`.
- `conectores/crossref-busqueda.ts:24` (búsqueda por ORCID, la que usa el escaneo): solo `CROSSREF_MAILTO`.

Si el servidor solo tiene `OPENALEX_EMAIL`, el panel dice «Configurada», pero la búsqueda del escaneo va sin `mailto`. Además, `OPENALEX_EMAIL` no está en `.env.example`. El efecto es menor: el correo es opcional y solo da acceso al «grupo cortés» de Crossref.

**Qué hacer (una de dos):**

- Contar solo `CROSSREF_MAILTO` para Crossref.
- O pedir a I6 que `crossref-busqueda.ts` use el mismo respaldo que `crossref.ts`. Esto toca Producción.

En los dos casos, documentar `OPENALEX_EMAIL` en `.env.example` o dejar de usarla.

### Detalles menores

- **Espacios en blanco.** La página trata una variable con solo espacios como ausente (`trim`). Los conectores, en cambio, la toman como presente. En la práctica no pasa, pero el panel y el conector podrían discrepar.
- **Google Scholar en ámbar.** Si el equipo no piensa contratar SerpAPI, «Sin configurar» en ámbar quedará siempre como aviso. Si es una fuente opcional por decisión del equipo, podría ir como «Opcional», igual que OpenAlex y Crossref.
- **El aviso de «Acciones»** sigue diciendo «Desde aquí puedes … administrar la clave de Scopus». Es cierto a través del enlace, pero ahora la clave se muestra en el panel de arriba. Se puede acortar.
- **La prueba de «nunca valores» del módulo** (`/key|secret|token|@|=/`) es débil por sí sola. La que de verdad lo comprueba es la de la página, con valores ficticios.

## 5. Lo que no se probó

- **El navegador con sesión real.** El autor revisó claro, oscuro y 390 px con dobles en Chrome aislado. Nadie vio la página real en la vista previa con sesión.
- **Las variables del servidor.** No sé qué variables tiene Vercel. El estado de Google Scholar y Crossref en producción depende de ellas.
- **Límite de esta revisión:** el autor es I1 y la revisión la hizo el mismo agente con que se escribió el PR. **No sustituye la aprobación de otra persona del equipo (D-006).**
