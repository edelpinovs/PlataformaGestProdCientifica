#!/usr/bin/env bash
# Instala la plataforma completa (aplicación, base, usuarios y archivos) en un Ubuntu o Debian limpio.
#   sudo bash deploy/instalar.sh
# Sin preguntas: sudo env DOMINIO=… TLS=interno|auto|archivo ADMIN_CORREO=… bash deploy/instalar.sh
# Para mover una instalación a otro servidor: sudo env RESPALDO=/ruta/pgpc-….tar.gz bash deploy/instalar.sh
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/comunes.sh"

[ "$(id -u)" -eq 0 ] || fallar "Ejecútalo con sudo."
command -v apt-get >/dev/null || fallar "Este instalador es para Ubuntu o Debian."

# Pregunta solo si la variable no viene definida (puede venir vacía) y hay terminal.
preguntar() {
  local variable="$1" texto="$2" omision="${3:-}" respuesta=""
  [ -n "${!variable+definida}" ] && return 0
  if [ -t 0 ]; then read -r -p "$texto${omision:+ [$omision]}: " respuesta; fi
  printf -v "$variable" '%s' "${respuesta:-$omision}"
}

instalar_orden() {
  printf '#!/bin/sh\nexec env PGPC_DIR=%q bash %q "$@"\n' "$PGPC_DIR" "$PGPC_APP/deploy/pgpc.sh" > /usr/local/bin/pgpc
  chmod 755 /usr/local/bin/pgpc
  printf '0 3 * * * root /usr/local/bin/pgpc respaldar >> /var/log/pgpc-respaldo.log 2>&1\n' > /etc/cron.d/pgpc
}

decir "1/6 Paquetes y Docker"
apt-get update -qq
apt-get install -y -qq ca-certificates cron curl git openssl >/dev/null
if ! docker compose version >/dev/null 2>&1; then
  curl -fsSL https://get.docker.com -o /tmp/get-docker.sh
  sh /tmp/get-docker.sh
fi

if [ -n "${RESPALDO:-}" ]; then
  decir "Restaurando desde $RESPALDO"
  restaurar "$(realpath "$RESPALDO")"
  instalar_orden
  decir "Listo. Comprueba con: sudo pgpc estado"
  exit 0
fi

[ -f "$PGPC_DIR/app.env" ] && fallar "Ya hay una instalación en $PGPC_DIR. Usa: sudo pgpc actualizar"

decir "2/6 Configuración"
preguntar DOMINIO "Dominio o IP con que se entrará" "$(hostname -I | awk '{print $1}')"
[[ "$DOMINIO" =~ ^[A-Za-z0-9.-]+$ ]] || fallar "Escribe solo el nombre o la IP, sin https:// ni rutas."
preguntar TLS "Certificado: interno (sin dominio), auto (Let's Encrypt) o archivo (de TI)" "interno"
case "$TLS" in
  interno) TLS_DIRECTIVA="tls internal" ;;
  auto) TLS_DIRECTIVA="" ;;
  archivo)
    TLS_DIRECTIVA="tls /certs/cert.pem /certs/key.pem"
    [ -f "$PGPC_DIR/certs/cert.pem" ] && [ -f "$PGPC_DIR/certs/key.pem" ] \
      || fallar "Copia primero cert.pem y key.pem a $PGPC_DIR/certs/"
    ;;
  *) fallar "TLS debe ser interno, auto o archivo." ;;
esac
preguntar ADMIN_CORREO "Correo del primer administrador (vacío si vas a copiar los datos actuales)"

decir "3/6 Supabase autoalojado"
mkdir -p "$PGPC_DIR/certs" "$PGPC_DIR/respaldos"
touch "$PGPC_DIR/certs/ca.crt"
if [ ! -f "$PGPC_DIR/supabase/docker-compose.yml" ]; then
  origen="$(mktemp -d)"
  git -C "$origen" init -q
  git -C "$origen" remote add origin https://github.com/supabase/supabase.git
  git -C "$origen" sparse-checkout set docker
  git -C "$origen" fetch -q --depth 1 --filter=blob:none origin "$SUPABASE_COMMIT"
  git -C "$origen" checkout -q FETCH_HEAD
  cp -a "$origen/docker" "$PGPC_DIR/supabase"
  rm -rf "$origen"
fi
cd "$PGPC_DIR/supabase"
# Un reintento tras un fallo conserva las claves: la base ya pudo crearse con ellas.
if [ ! -f .env ]; then
  cp .env.example .env
  chmod 600 .env
  sh utils/generate-keys.sh --update-env >/dev/null
  rm -f .env.old
fi
poner .env DOMINIO "$DOMINIO"
poner .env TLS_DIRECTIVA "$TLS_DIRECTIVA"
poner .env SUPABASE_PUBLIC_URL "https://$DOMINIO"
poner .env API_EXTERNAL_URL "https://$DOMINIO/auth/v1"
poner .env SITE_URL "https://$DOMINIO"
poner .env ADDITIONAL_REDIRECT_URLS "https://$DOMINIO/**"
# Las cuentas las crea la administración: nadie se registra solo.
poner .env DISABLE_SIGNUP true
poner .env ENABLE_PHONE_SIGNUP false
poner .env ENABLE_PHONE_AUTOCONFIRM false

(umask 077 && cat > "$PGPC_DIR/app.env" <<FIN
DATABASE_URL=postgresql://postgres:$(leer .env POSTGRES_PASSWORD)@db:5432/postgres
NEXT_PUBLIC_SUPABASE_URL=https://$DOMINIO
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=$(leer .env ANON_KEY)
# Motor de escaneo (opcionales). SCOPUS_CLAVE_MAESTRA debe ser la misma de la instalación de origen.
SCOPUS_API_KEY=
SCOPUS_CLAVE_MAESTRA=
OPENALEX_API_KEY=
OPENALEX_EMAIL=
SERPAPI_API_KEY=
CROSSREF_MAILTO=
FIN
)
cd "$PGPC_APP"

decir "4/6 Compilando la plataforma (varios minutos)"
compilar

decir "5/6 Arrancando base de datos y aplicando migraciones"
dc up -d --wait db auth storage api-gw meta studio
migrar_esquema

decir "6/6 Publicando"
levantar
instalar_orden
if [ -n "$ADMIN_CORREO" ]; then
  dc run --rm -T -e ADMIN_CORREO="$ADMIN_CORREO" herramientas npm run crear-admin
fi

decir "Instalación lista: https://$DOMINIO"
echo "Configuración y secretos en $PGPC_DIR (guarda una copia en un gestor de contraseñas)."
if [ "$TLS" = interno ]; then
  echo "Certificado propio: instala $PGPC_DIR/certs/ca.crt en los equipos para evitar el aviso del navegador."
fi
echo "Órdenes disponibles: pgpc ayuda"
