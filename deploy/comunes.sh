# Variables y funciones compartidas por instalar.sh y pgpc.sh. Se carga con `source`.
PGPC_APP="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PGPC_DIR="${PGPC_DIR:-/opt/pgpc}"
# Versión de Supabase autoalojado probada con esta plataforma. Cambiarla es una actualización: probarla antes.
SUPABASE_COMMIT="db0dee4a8d00bb4bbdf41e897aac07b8946b23da"
VOLUMENES=(supabase_db-config supabase_caddy_data)

decir() { printf '\n\033[1m%s\033[0m\n' "$*"; }
fallar() { printf 'Error: %s\n' "$*" >&2; exit 1; }

repo() { git -c safe.directory="$PGPC_APP" -C "$PGPC_APP" "$@"; }

# Escribe CLAVE=valor en un archivo de entorno, reemplazando la línea si ya existe.
poner() {
  local archivo="$1" clave="$2" valor="$3" tmp
  tmp="$(mktemp)"
  grep -v "^${clave}=" "$archivo" > "$tmp" || true
  printf '%s=%s\n' "$clave" "$valor" >> "$tmp"
  cat "$tmp" > "$archivo"
  rm -f "$tmp"
}

leer() { grep "^$2=" "$1" | tail -n1 | cut -d= -f2-; }

dc() {
  PGPC_APP="$PGPC_APP" PGPC_DIR="$PGPC_DIR" PGPC_COMMIT="$(repo rev-parse HEAD)" \
    docker compose --project-directory "$PGPC_DIR/supabase" --env-file "$PGPC_DIR/supabase/.env" \
      -f "$PGPC_DIR/supabase/docker-compose.yml" -f "$PGPC_APP/deploy/compose.yaml" "$@"
}

herramienta() { dc run --rm -T herramientas "$@"; }

# Con certificado interno, la aplicación necesita confiar en la autoridad que creó Caddy.
copiar_ca() {
  [ "$(leer "$PGPC_DIR/supabase/.env" TLS_DIRECTIVA)" = "tls internal" ] || return 0
  local i
  for i in $(seq 1 30); do
    if dc cp caddy:/data/caddy/pki/authorities/local/root.crt "$PGPC_DIR/certs/ca.crt" >/dev/null 2>&1; then
      chmod 644 "$PGPC_DIR/certs/ca.crt"
      return 0
    fi
    sleep 2
  done
  fallar "Caddy no generó su certificado. Revisa: pgpc registros caddy"
}

levantar() {
  dc up -d --wait db auth storage api-gw meta studio
  dc up -d caddy
  copiar_ca
  dc up -d --wait app
}

migrar_esquema() { herramienta npm run db:migrar; }

compilar() { dc --profile herramientas build app herramientas; }

respaldar() {
  local destino="$PGPC_DIR/respaldos" tmp archivo volumen
  archivo="$destino/pgpc-$(date +%Y%m%d-%H%M%S).tar.gz"
  mkdir -p "$destino"
  chmod 700 "$destino"
  tmp="$(mktemp -d "$destino/.tmp-XXXXXX")"
  # Copia en frío: con todo detenido, base y archivos quedan consistentes.
  dc stop
  # Si algo falla a medias, el sitio vuelve a arrancar.
  trap 'dc up -d db auth storage api-gw meta studio caddy app' EXIT
  repo rev-parse HEAD > "$tmp/commit"
  tar --numeric-owner -C "$PGPC_DIR" -cf "$tmp/instalacion.tar" supabase certs app.env
  for volumen in "${VOLUMENES[@]}"; do
    docker run --rm -v "$volumen:/v:ro" -v "$tmp:/r" alpine tar --numeric-owner -C /v -cf "/r/$volumen.tar" .
  done
  (umask 077 && tar -C "$tmp" -czf "$archivo" .)
  trap - EXIT
  rm -rf "$tmp"
  levantar
  # Se conservan los 14 más recientes.
  ls -1t "$destino"/pgpc-*.tar.gz | tail -n +15 | xargs -r rm -f
  echo "Respaldo: $archivo"
}

# Deja la instalación como estaba en el respaldo, código incluido. Lo anterior se aparta, no se borra.
restaurar() {
  local archivo="$1" tmp volumen commit
  [ -f "$archivo" ] || fallar "No existe el respaldo $archivo"
  tmp="$(mktemp -d)"
  tar -C "$tmp" -xzf "$archivo"
  commit="$(cat "$tmp/commit")"
  repo checkout --quiet "$commit" \
    || fallar "No se pudo cambiar el código a $commit. Ejecuta git fetch y revisa cambios locales."
  mkdir -p "$PGPC_DIR"
  if [ -f "$PGPC_DIR/supabase/.env" ]; then
    dc down
    mv "$PGPC_DIR/supabase" "$PGPC_DIR/supabase.antes-$(date +%Y%m%d-%H%M%S)"
  fi
  tar --numeric-owner -C "$PGPC_DIR" -xf "$tmp/instalacion.tar"
  for volumen in "${VOLUMENES[@]}"; do
    docker run --rm -v "$volumen:/v" -v "$tmp:/r:ro" alpine \
      sh -c "find /v -mindepth 1 -delete && tar --numeric-owner -C /v -xf /r/$volumen.tar"
  done
  rm -rf "$tmp"
  compilar
  levantar
}
