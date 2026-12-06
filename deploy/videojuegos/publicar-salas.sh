#!/usr/bin/env bash
# publicar-salas: instala o actualiza el servidor de partidas online de SAN PALMERAS (06/12/2026).
#
# Node + ws, servicio systemd san-palmeras-salas en 127.0.0.1:8791, BAJO DEMANDA: lo arranca la primera
# conexión a 127.0.0.1:8790 (san-palmeras-salas-proxy.socket) y se para 20 min después de la última.
# nginx pasa wss://danielmateu.es/videojuegos/palmerales/ws a 8790 (snippet videojuegos.conf).
# Datos en /var/lib/san-palmeras/salas (no se tocan nunca al publicar).
# Unidades: deploy/videojuegos/san-palmeras-salas*.{service,socket}, enlazadas en /etc/systemd/system/.
#   /var/www/videojuegos/palmerales/salas/codigo            versión en marcha
#   /var/www/videojuegos/palmerales/salas/codigo.anterior   la de antes, para volver atrás
#
# Uso:
#   publicar-salas <fichero.tgz>   instala el .tgz (contenido de server/, sin node_modules) y reinicia
#   publicar-salas --anterior      vuelve a la versión anterior y reinicia
#   publicar-salas --estado        estado del servicio y respuesta de /salud
#
# Si tras reiniciar /salud no responde en 20 s, vuelve sola a la versión anterior.
# Instalado como /usr/local/bin/publicar-salas -> /var/www/danielmateu.es/deploy/videojuegos/publicar-salas.sh

set -euo pipefail

BASE=/var/www/videojuegos/palmerales/salas
SERVICIO=san-palmeras-salas
SALUD=http://127.0.0.1:8790/salud

uso() { sed -n '12,15p' "$0" | sed 's/^# \{0,1\}//' >&2; exit 2; }
fallo() { echo "ERROR: $*" >&2; exit 1; }

hay_servicio() { systemctl is-enabled --quiet "$SERVICIO-proxy.socket" 2>/dev/null; }

sano() {
    for _ in $(seq 1 20); do
        curl -fsS --max-time 2 "$SALUD" >/dev/null 2>&1 && return 0
        sleep 1
    done
    return 1
}

reiniciar_y_comprobar() {
    # Si está en marcha se reinicia (guarda las partidas al pararse y los jugadores se reconectan solos);
    # si está parado no hace falta: la comprobación de /salud pasa por 8790 y lo arranca con el código nuevo.
    systemctl try-restart "$SERVICIO"
    if sano; then
        echo "En marcha: $(curl -fsS --max-time 2 "$SALUD" | head -c 200)"
        return 0
    fi
    journalctl -u "$SERVICIO" -n 15 --no-pager >&2 || true
    return 1
}

intercambiar() {   # codigo <-> codigo.anterior
    [ -d "$BASE/codigo.anterior" ] || fallo "no hay versión anterior"
    mv -T "$BASE/codigo" "$BASE/.codigo.cambio"
    mv -T "$BASE/codigo.anterior" "$BASE/codigo"
    mv -T "$BASE/.codigo.cambio" "$BASE/codigo.anterior"
}

[ $# -ge 1 ] || uso
case $1 in
    --estado)
        echo "puerta (8790): $(systemctl is-active "$SERVICIO-proxy.socket")   servidor: $(systemctl is-active "$SERVICIO") (se para solo 20 min después de la última conexión)"
        curl -fsS --max-time 2 "$SALUD" 2>/dev/null && echo || echo "/salud no responde"
        ;;
    --anterior)
        intercambiar
        reiniciar_y_comprobar || fallo "la versión anterior tampoco arranca"
        ;;
    -*)
        uso
        ;;
    *)
        tgz=$1
        [ -f "$tgz" ] || fallo "no encuentro $tgz"
        nuevo=$BASE/.nuevo-$(date +%Y%m%d%H%M%S)
        cache=$(mktemp -d)
        trap 'rm -rf -- "$nuevo" "$cache"' EXIT
        mkdir -p "$nuevo"
        tar -xzf "$tgz" -C "$nuevo" --no-same-owner --no-same-permissions --warning=no-unknown-keyword
        [ -f "$nuevo/package.json" ] || fallo "el paquete no tiene package.json en la raíz (¿es el contenido de server/?)"
        if [ -n "$(find "$nuevo" -type l -print -quit)" ]; then fallo "el paquete trae enlaces simbólicos; no se instala"; fi
        rm -rf -- "$nuevo/node_modules"
        # Dependencias sin scripts de instalación (ws no los necesita).
        if [ -f "$nuevo/package-lock.json" ]; then
            (cd "$nuevo" && npm_config_cache=$cache npm ci --omit=dev --ignore-scripts --no-audit --no-fund --loglevel=error)
        else
            (cd "$nuevo" && npm_config_cache=$cache npm install --omit=dev --ignore-scripts --no-audit --no-fund --loglevel=error)
        fi
        chown -R root:root "$nuevo"; chmod -R u=rwX,go=rX "$nuevo"
        rm -rf -- "$BASE/codigo.anterior"
        [ -d "$BASE/codigo" ] && mv -T "$BASE/codigo" "$BASE/codigo.anterior"
        mv -T "$nuevo" "$BASE/codigo"
        trap 'rm -rf -- "$cache"' EXIT
        rm -f -- "$tgz"
        if ! hay_servicio; then
            echo "Código subido a $BASE/codigo. Es la primera vez: falta revisarlo en el servidor y activarlo."
            exit 0
        fi
        if reiniciar_y_comprobar; then
            echo "Servidor de partidas actualizado."
        else
            echo "La versión nueva no arranca: vuelvo a la anterior." >&2
            intercambiar
            reiniciar_y_comprobar || true
            fallo "no se ha publicado la versión nueva (mira el error de arriba)"
        fi
        ;;
esac
