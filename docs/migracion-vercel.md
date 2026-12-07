# Migración de Vercel a un servidor Linux de CUValles

Análisis del 7 de diciembre de 2026 sobre `main` (`2965875`). Es solo lectura: no se cambió código ni configuración, y no se compiló ni se desplegó nada fuera de Vercel.

## Actualización

Después de este análisis se pidió mover **también la base de datos** a un servidor dedicado (opción B de la sección 4), con una instalación repetible. El trabajo se sigue en el [#496](https://github.com/edelpinovs/PlataformaGestProdCientifica/issues/496). La recomendación de empezar solo por la aplicación queda como etapa intermedia de prueba.

## Resumen

- **La migración de la aplicación es de poco riesgo.** No usa ningún paquete ni servicio propio de Vercel; es un Next.js que corre en cualquier servidor con Node.
- **La dependencia fuerte es Supabase** (usuarios, base de datos y archivos), no Vercel.
- **Propuesta:** mover primero solo la aplicación, con Docker Compose y nginx, y dejar Supabase donde está. Mover los datos a CUValles sería una segunda fase, con su propia decisión.
- **Lo que se pierde al salir de Vercel** y hay que reemplazar: despliegue automático al integrar en `main`, vista previa por PR, certificado HTTPS y reversa con un clic.

## 1. Framework y versión

| Componente | Versión |
|---|---|
| Next.js (App Router) | 16.3.6 |
| React | 19.2.8 |
| TypeScript | 5.x |
| Node.js | 24 en CI (Next exige 20.9 o superior) |
| Prisma con `@prisma/adapter-pg` | 7.10 |
| Supabase (`@supabase/ssr`, `supabase-js`) | 0.12 y 2.x |
| Tailwind CSS | 4 |

Gestor de paquetes: npm. `postinstall` ejecuta `prisma generate`.

## 2. Dependencias y servicios de Vercel

**No hay dependencias `@vercel/*`.**

| Servicio o función | ¿Se usa? | Qué implica fuera de Vercel |
|---|---|---|
| Vercel Postgres | No | La base es de Supabase. |
| Vercel KV | No | — |
| Vercel Blob | No | Los archivos están en Supabase Storage. |
| Crons | No | `vercel.json` no declara ninguno. `/api/cron/escaneo` está retirada y responde 410. No hace falta `CRON_SECRET`, aunque un comentario de `src/proxy.ts` aún lo menciona. |
| Middleware / Edge | `src/proxy.ts`; ninguna ruta pide el runtime `edge` | Funciona igual con Node. |
| `next/image` | No (`marca.tsx` usa `<img>`) | No hay optimización de imágenes que configurar. |
| `next/font/google` | Sí (`src/app/layout.tsx`) | La compilación necesita salida a internet para descargar las fuentes. |
| `after()` | Sí: lectura de cargas y escaneo | Funciona, pero el proceso debe tener tiempo para terminar al reiniciarse (ver 5.3). |
| `maxDuration = 300` | Sí: tres páginas | Es un límite de la plataforma; con `next start` no corta nada. |
| `VERCEL_ENV`, `VERCEL_GIT_COMMIT_SHA` | Sí: `/administracion/sistema` | Sin ellas la pantalla muestra «Local» y sin versión. Hay que reemplazarlas. |
| Subida de archivos de hasta 50 MB | Directo del navegador a Supabase Storage | Sigue igual; los archivos no pasan por nginx. |

## 3. Variables de entorno

Solo nombres. Los valores no van en el repositorio.

### En el servidor, para la aplicación

| Variable | Obligatoria | Notas |
|---|:-:|---|
| `DATABASE_URL` | Sí | Conexión de la aplicación. |
| `NEXT_PUBLIC_SUPABASE_URL` | Sí | **Se incrusta al compilar.** |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Sí | **Se incrusta al compilar.** |
| `SCOPUS_CLAVE_MAESTRA` | Si hay clave de Scopus guardada | **Debe ser exactamente la misma que en Vercel**; con otra no se puede descifrar lo guardado. |
| `SCOPUS_API_KEY` | No | |
| `OPENALEX_API_KEY` | No | |
| `OPENALEX_EMAIL` | No | La lee el código pero falta en `.env.example`. |
| `SERPAPI_API_KEY` | No | Google Scholar. |
| `CROSSREF_MAILTO` | No | |

### Nuevas, propias del servidor

| Variable | Para qué |
|---|---|
| `NODE_ENV`, `PORT`, `HOSTNAME` | Ejecución estándar de Next.js. |
| `APP_ENTORNO`, `APP_COMMIT` (nombres propuestos) | Sustituyen a `VERCEL_ENV` y `VERCEL_GIT_COMMIT_SHA`. |

### Fuera del servidor web

| Variable | Dónde |
|---|---|
| `DIRECT_URL` | Migraciones y scripts. |
| `SUPABASE_SECRET_KEY`, `ADMIN_CORREO` | Solo en la máquina de quien administra. |
| `SITIO_URL` | Scripts de invitación; **cambia al dominio nuevo**. |
| `WIKI_DIR`, `CHROME_BIN` | Herramientas y pruebas locales. |
| `PRODUCCION_DEMO` | Demostración local; no definirla en el servidor. |

`SIIAU_TIPO_USUARIO_URL` y `SIIAU_VALIDATE_URL` aparecen comentadas en `.env.example`; el inicio de sesión con SIIAU no está activo.

## 4. Base de datos y conexión

- **Motor:** PostgreSQL administrado por Supabase (región `us-west-2`), con la extensión `pg_trgm`.
- **Aplicación:** `src/lib/prisma.ts` usa `PrismaPg` con `DATABASE_URL`, el *Transaction pooler* (puerto 6543). Una instancia por proceso.
- **Migraciones y scripts:** `DIRECT_URL`, el *Session pooler* (puerto 5432). Las migraciones se aplican con `npm run db:migrar`.
- **Usuarios:** Supabase Auth. `Perfil.id` es el identificador del usuario en `auth.users`.
- **Archivos:** bucket privado `resultados-convocatorias`.
- **Producción y desarrollo comparten hoy la misma base** (#42, D-219, pendiente).

### Por qué no basta un PostgreSQL propio

Las migraciones crean el bucket en `storage.buckets`, definen políticas en `storage.objects` y usan `auth.uid()` y los roles de Supabase. En un PostgreSQL sin Supabase fallan. Además habría que reescribir el inicio de sesión, las invitaciones y la carga de archivos.

| Opción para los datos | Trabajo | Comentario |
|---|---|---|
| **A. Seguir en Supabase en la nube** (recomendada para empezar) | Nulo | El servidor necesita salida HTTPS y a los puertos 6543 y 5432. |
| B. Supabase autoalojado en CUValles | Medio | El código casi no cambia, pero hay que operar varios contenedores, respaldos, actualizaciones y SMTP, y migrar usuarios y archivos. |
| C. PostgreSQL puro con autenticación y archivos propios | Alto | Reescritura. No se recomienda. |

Si el motivo de la migración es que los datos de profesores queden en CUValles, la opción A no lo cumple y hay que planear la B.

## 5. Cambios y propuesta

### 5.1 Archivos

| Archivo | Cambio |
|---|---|
| `next.config.ts` | Agregar `output: "standalone"`. |
| `Dockerfile` (nuevo) | Compilación por etapas sobre `node:24-bookworm-slim`; las `NEXT_PUBLIC_*` como argumentos; copiar `public/` y `.next/static` junto a la salida *standalone*. |
| `.dockerignore` (nuevo) | Excluir `.env*`, `datos-reales/`, `scripts/equipo.txt`, `scripts/invitaciones-*`, `.git`, `node_modules`, `.next`. Evita meter secretos o datos personales en la imagen. |
| `compose.yaml` (nuevo) | Servicio de la aplicación, reinicio automático, tiempo de apagado y comprobación de salud. |
| `deploy/nginx.conf` (nuevo) | HTTPS y proxy inverso. |
| `src/app/administracion/sistema/page.tsx` y `src/modules/administracion/sistema.ts` (con sus pruebas) | Leer las variables nuevas de entorno y versión. Es del módulo de Administración: se acuerda con su responsable. |
| `.env.example` | Variables nuevas, `OPENALEX_EMAIL` y el `SITIO_URL` nuevo. |
| `.github/workflows/` | Opcional: construir y publicar la imagen al integrar en `main`. |
| `vercel.json`, `public/vercel.svg` | Borrar cuando Vercel se apague, no antes. |
| `src/proxy.ts` | Solo corregir el comentario sobre `CRON_SECRET`. |
| `README.md`, `AGENTS.md`, `docs/OPERACION.md`, `docs/SEPARAR_PRODUCCION.md`, `docs/STACK.md`, `docs/DECISIONES.md` | Nueva forma de desplegar y registro de la decisión. |

### 5.2 Docker o PM2

| Criterio | Docker Compose | PM2 |
|---|---|---|
| Mismo entorno en CI y servidor | Sí, versión de Node incluida | Depende de lo instalado en el servidor |
| Reversa | Volver a la imagen anterior | Volver al commit y recompilar |
| Compilación | Puede hacerse fuera del servidor | Normalmente en el servidor |
| Convivir con otras aplicaciones | Aisladas | Comparten Node y sistema |
| Pasar a la opción B de datos | Supabase autoalojado ya usa Compose | Habría que instalar Docker de todos modos |
| Dificultad | Hay que aprender Docker | Más sencillo de entender al principio |

**Recomendación: Docker Compose, una sola instancia, con nginx delante.** PM2 solo si TI de CUValles no permite Docker en ese servidor.

### 5.3 Puntos que no se deben olvidar

1. **Apagado ordenado.** Las tareas con `after()` necesitan margen al reiniciar: fijar `stop_grace_period` (Docker espera 10 s por omisión) o `kill_timeout` (PM2 espera 1.6 s). Un escaneo o una lectura pueden durar más; conviene desplegar sin tareas en curso.
2. **nginx** debe reenviar `Host`, `X-Forwarded-Host` y `X-Forwarded-Proto` (las Server Actions comparan el origen de la petición), desactivar el *buffering* y ampliar `proxy_read_timeout`.
3. **HTTPS obligatorio**: hace falta dominio y certificado. Sin él, las credenciales viajan en claro.
4. **Supabase Auth:** cambiar *Site URL* y *Redirect URLs* al dominio nuevo. Los enlaces de invitación ya generados apuntan al dominio anterior.
5. **Sesiones:** al cambiar de dominio, todas las personas tendrán que volver a iniciar sesión.
6. **Red:** salida a Supabase, OpenAlex, Crossref, Scopus, SerpAPI y, al compilar, Google Fonts y npm. Probar Scopus desde el servidor: el acceso puede depender de la IP.
7. **Migraciones (D-275):** hoy integrar en `main` publica de inmediato. Con despliegue propio, el orden pasa a ser integrar, migrar y desplegar, seguido y por la misma persona. Las migraciones que quitan o renombran siguen dividiéndose en dos PR.
8. **Repositorio público:** no usar un *runner* de GitHub Actions autoalojado en ese servidor, porque un PR externo podría llegar a ejecutar código en él. Mejor que el servidor descargue la imagen o el código.
9. **Operación:** definir quién actualiza el sistema, revisa registros, renueva certificados, respalda los secretos y atiende caídas.

### 5.4 Orden sugerido

1. Resolver las preguntas de abajo y registrar la decisión.
2. Agregar Docker y `standalone` en un PR; Vercel sigue funcionando igual.
3. Levantar el servidor con un dominio de prueba y la base de desarrollo.
4. Probar inicio de sesión, invitación, carga de un archivo ficticio, escaneo, exportaciones y `/administracion/sistema`.
5. Separar la base de producción (#42), mejor en el mismo corte.
6. Cambiar el dominio, mantener Vercel unos días como reversa y después apagarlo.

## Preguntas para CUValles y el equipo

1. ~~¿Los datos también deben quedar en CUValles?~~ Sí: aplicación y base de datos (#496).
2. ¿Qué distribución de Linux, memoria y disco tiene el servidor? ¿Permite Docker?
3. ¿Habrá dominio institucional y certificado? ¿Quién los gestiona?
4. ¿El sitio será público o solo accesible desde la red de la UDG o por VPN?
5. ¿Quién administrará el servidor después del semestre?
6. ¿Se conservan las vistas previas por PR en Vercel o se deja de usarlas?
