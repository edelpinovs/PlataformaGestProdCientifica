# Revisión del PR #487: la carga de cuerpos académicos no exige PRODEP al primer integrante (D-309, #359)

Revisión del [PR #487](https://github.com/edelpinovs/PlataformaGestProdCientifica/pull/487) de `marisleidysvazquez8293-arch` (I4, módulo M4 Cuerpos académicos). `Refs #359`: ajusta el script de la fase F7 de la importación de datos reales 2027 para aplicar **D-309**, la excepción a D-109 solo para esa carga; no cierra el issue, que sigue necesitando la simulación nueva y la carga.

| Campo | Valor |
|---|---|
| PR | #487 (`Refs #359`) |
| Autora | @marisleidysvazquez8293-arch (I4) |
| Rama | `feat/M4-D-309-importar-cuerpos` → `main` |
| Commit revisado | `9c26203`, mezclado con `main` (la base del PR iba atrás; la mezcla no tuvo conflictos) |
| Fecha de la revisión | 2026-11-29 |
| Revisó | Claude Code, a petición de @edelpinovs (I1) |
| Entorno | Local (Windows 10, Node 24), en una carpeta aparte (`git worktree`), con el cliente de Prisma generado con una URL ficticia. Sin base de datos, sin escribir en ella y sin abrir el contenido de ningún archivo de `datos-reales/` |
| Dictamen | **Aprobable con comentarios.** El cambio hace lo que D-309 acuerda, es pequeño, está bien probado con datos ficticios y no toca la pantalla ni `revisarAltaIntegrante`. Hay un comentario de diseño: la excepción se escribe como «lo que quede rechazado se acepta», lo que dejaría de respetar cualquier regla nueva que se agregue a la pantalla (hallazgo 1) |

**Límite de esta revisión:** la hace un agente a petición de I1. No sustituye la aprobación de una persona del equipo (D-006).

## 1. Alcance

| Qué | Cambio | Archivos |
|---|---|---|
| Regla del primer integrante | El paso 4 del plan ya no rechaza por D-109: quien es de tiempo completo y activo entra, en el orden del Excel, tenga o no PRODEP vigente; siguen D-108 y D-111. Se eliminan el motivo `sin_prodep`, la lista de espera de quien no tenía PRODEP y su segunda pasada | `scripts/lib/importar-cuerpos.ts` |
| Textos | `sin_integrantes` pasa a «Ningún integrante pasa las reglas (D-108)»; los comentarios citan D-309 en lugar de D-288 | `importar-cuerpos.ts`, `scripts/importar-cuerpos.ts` |
| Pruebas | Tres casos reescritos: el primer integrante sin PRODEP entra, un CA sin nadie con PRODEP se crea, y siguen el rechazo de quien no es de tiempo completo o no está activo y el líder que no quedó como integrante | `scripts/lib/importar-cuerpos.test.ts` |
| Documentación | `docs/IMPORTACION_DATOS_REALES.md`: sección F7, tabla de fases y pendientes con D-309, y nota de que la simulación nueva queda pendiente | `docs/IMPORTACION_DATOS_REALES.md` |

La pantalla de Cuerpos académicos y `revisarAltaIntegrante` no cambian (D-309 lo pide expresamente). Sin cambios de esquema, migración ni dependencias, y no se escribió en la base.

## 2. Verificaciones automáticas

| Verificación | Resultado |
|---|---|
| `npm test` (PR mezclado con `main`) | Correcto: 169 archivos, 2028 pruebas |
| `npm run lint` | Correcto |
| `npm run typecheck` | Correcto (cubre `scripts/`, así que valida el tipo `MotivoIntegrante` sin `sin_prodep`) |
| CI de GitHub (`verificar`) y vista previa de Vercel | Correctos (`verificar` en 2 min 2 s) |
| Mezcla con `main` | Sin conflictos; GitHub la marca `MERGEABLE` |
| `npm run importar:cuerpos:simular` | **No se corrió**: no existe `datos-reales/pgpc-2027` en este equipo (el PR lo declara) |
| `npm run build` local | **No lo corrí** (lo cubre el CI) |

## 3. Lo que se revisó y está bien

- **Aplica D-309 tal como se acordó.** Entran los integrantes de tiempo completo y activos en el orden del Excel; el líder solo si quedó como integrante; quien no pasa D-108 o no está en la base va al informe. Es una excepción **solo del script**: `revisarAltaIntegrante` y la pantalla siguen exigiendo D-109 en las altas nuevas.
- **Todas las demás reglas siguen.** Las pruebas conservan el rechazo por tiempo completo, contratación pendiente y estatus no activo (con sus mensajes en español) y el del líder que no quedó como integrante (D-111).
- **Es el único rechazo que se levanta.** Revisé `revisarAltaIntegrante`: después de tiempo completo, estatus y «ya es integrante», la única condición que queda es D-109 (el primero sin PRODEP); la de «quitaría el último PRODEP» no puede ocurrir en un alta, porque agregar a alguien nunca quita PRODEP al conjunto. Por eso, hoy, aceptar lo que queda es equivalente a omitir solo D-109.
- **El código quedó más simple.** Desaparecen la lista de espera, la segunda pasada y el motivo `sin_prodep`; `typecheck` confirma que nada más los usaba.
- **La documentación queda coherente con D-309.** La guía sustituye D-288 por D-309, deja claro qué simulación es anterior (0 a crear) y cuál falta, y actualiza la tabla de fases y los pendientes (punto 3).
- **No inventa conteos.** Como no hay paquete en este equipo, la guía dice que no se volvió a simular y no estima cifras nuevas.
- **Datos ficticios** en todas las pruebas, y sin migración ni escritura en la base.

## 4. Hallazgos

### Hallazgo 1 (bajo): la excepción acepta cualquier rechazo que no reconoce, no solo el de D-109

En `intentar`, el rechazo de `revisarAltaIntegrante` se clasifica por motivo y, si no es contratación, tiempo completo, estatus ni repetido, la rama final es `else aceptados.push(...)`. Hoy el único rechazo posible en ese punto es D-109, así que funciona (apartado 3). Pero la rama dice «lo que quede, acéptalo», no «acepta lo que rechaza solo D-109».

Si alguien agrega más adelante una regla de alta a la pantalla (por ejemplo, un máximo de integrantes), el importador la ignoraría **sin avisar**. Lo comprobé con una regla hipotética de «máximo dos integrantes» añadida a `revisarAltaIntegrante` (R1): el importador aceptó a los cuatro (`aceptados: [1,2,3,4]`, sin omitidos) cuando la pantalla habría rechazado a los dos últimos.

**Qué hacer:** hacer explícita la excepción en lugar de aceptar el resto: revisar al profesor como si tuviera PRODEP (`revisarAltaIntegrante({ ...paraCa(profesor), prodepActivo: true }, resumen())`) y dejar que cualquier rechazo siga siendo un rechazo. Así se levanta solo D-109, y una regla nueva se respeta en la carga. Con la prueba de «una regla nueva de la pantalla sigue rechazando» como la de R1.

### Detalles menores

- **Un CA creado puede quedar sin PRODEP.** Es lo que D-309 acuerda, y nada más en el código depende de que lo tenga (Calidad de datos solo mide vigencias vencidas); sin embargo, la pantalla de ese CA mostrará a todos «Sin PRODEP vigente» y el aviso de «el último PRODEP» no aplicará hasta que haya uno. Conviene verlo en la pantalla antes de aplicar (la propia guía lo deja pendiente).
- **Las estimaciones históricas siguen en la guía.** El párrafo de «17 CA, 55 integrantes, 15 con líder y 32 LGAC, suponiendo PRODEP vigente» sigue ahí, marcado como suposición; con D-309 esa suposición ya no hace falta, y los conteos reales saldrán de la simulación nueva.
- **La descripción del PR** deja sin marcar la simulación, el ensayo local y la aplicación (correctamente: no se hicieron) y conserva el pie «Made with Cursor».
- **Lo que queda del #359** es la simulación con el paquete, anotar sus conteos, el ensayo local y aplicar con respaldo y aviso al equipo.

## 5. Pruebas de revisión

Archivo temporal `scripts/lib/_revision487.test.ts`, borrado después. Reemplaza `revisarAltaIntegrante` por una versión que, además de las reglas reales, rechaza al tercer integrante («Máximo de integrantes alcanzado»), y ejecuta `planCuerpos` con cuatro profesores ficticios de tiempo completo y activos.

| # | Caso | Resultado |
|---|---|---|
| R1 | Una regla nueva de la pantalla (máximo de dos) con cuatro integrantes válidos | El importador acepta los cuatro y no omite a nadie → hallazgo 1 |

No se corrieron simulaciones con datos reales ni se abrió el contenido de `datos-reales/`.

## 6. Lo que no se probó

- **`importar:cuerpos:simular` con el paquete real**: no está en este equipo; no hay conteos nuevos.
- **`aplicar` y `revertir`**, ni el ensayo local completo (aplazado en el equipo de I1: Docker/WSL no corre).
- **La pantalla de un cuerpo creado sin PRODEP** (detalle, líder e integrantes).
- **`npm run build`** local.
- **Límite de esta revisión:** no es una revisión independiente. La aprobación en GitHub debe darla otra persona del equipo (D-006).
