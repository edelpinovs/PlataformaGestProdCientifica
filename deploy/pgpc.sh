#!/usr/bin/env bash
# Operación diaria de la instalación propia. Se invoca como `sudo pgpc <orden>`.
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/comunes.sh"

ayuda() {
  cat <<'FIN'
pgpc estado                      servicios y versión
pgpc registros [servicio]        registros (app, auth, storage, db, caddy)
pgpc actualizar                  trae main, compila, respalda, migra y reinicia
pgpc respaldar                   copia completa (el sitio se detiene un momento)
pgpc restaurar <archivo>         vuelve a un respaldo, con su versión del código
pgpc arrancar | parar | reiniciar-app
pgpc admin <correo>              crea o promueve un administrador
pgpc invitar <correo> <rol>      genera un enlace de acceso
pgpc migrar-datos <origen.env> [--reemplazar]   copia base, usuarios y archivos desde Supabase
FIN
}

main() {
  local orden="${1:-ayuda}"
  shift || true
  if [ "$orden" = ayuda ]; then ayuda; return; fi
  [ "$(id -u)" -eq 0 ] || fallar "Ejecútalo con sudo."
  [ -f "$PGPC_DIR/app.env" ] || fallar "No hay instalación en $PGPC_DIR."
  case "$orden" in
    estado) dc ps; repo log -1 --oneline ;;
    registros) dc logs --tail=200 -f "$@" ;;
    arrancar) levantar ;;
    parar) dc stop ;;
    # Recrea el contenedor para que lea los cambios de app.env.
    reiniciar-app) dc up -d --force-recreate --wait app ;;
    respaldar) respaldar ;;
    restaurar)
      [ $# -eq 1 ] || fallar "Uso: pgpc restaurar <archivo>"
      restaurar "$(realpath "$1")"
      ;;
    actualizar)
      repo checkout --quiet main
      repo pull --ff-only
      # Se vuelve a invocar para usar los scripts recién descargados.
      exec bash "$PGPC_APP/deploy/pgpc.sh" _aplicar
      ;;
    _aplicar)
      # Compilar antes de detener nada: si falla, el sitio sigue en la versión anterior.
      compilar
      respaldar
      migrar_esquema
      levantar
      ;;
    admin)
      [ $# -eq 1 ] || fallar "Uso: pgpc admin <correo>"
      dc run --rm -T -e ADMIN_CORREO="$1" herramientas npm run crear-admin
      ;;
    invitar) herramienta npm run invitar -- "$@" ;;
    migrar-datos)
      [ $# -ge 1 ] && [ -f "$1" ] || fallar "Uso: pgpc migrar-datos <origen.env> [--reemplazar]"
      local origen
      origen="$(realpath "$1")"
      shift
      respaldar
      dc run --rm -T --env-from-file "$origen" herramientas npx tsx scripts/migrar-instalacion.ts "$@"
      dc up -d --force-recreate --wait app
      echo "Copia terminada. Borra $origen: contiene las llaves de la instalación anterior."
      ;;
    *) ayuda; exit 1 ;;
  esac
}

main "$@"
