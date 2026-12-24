#!/usr/bin/env bash
# publicar-duelo: publica y gestiona las versiones de LAST OF THE WIZARDS, antes DUELO DE MAGOS (24/12/2026).
#
# No es un juego estático: un proceso de Node (duelo-magos.service, 127.0.0.1:5290) sirve la web, la API y /ws.
#   /var/www/videojuegos/duelo-magos/releases/<AAAA-MM-DD_HHMMSS>/   una carpeta por versión (con su node_modules)
#   /var/www/videojuegos/duelo-magos/current -> releases/<la publicada>
#   /var/lib/duelo-magos/duelo.db            la base: publicar o volver atrás NUNCA la toca
#   /var/backups/duelo-magos/{diarias,antes-de-publicar}/<fecha>/    copias (14 de cada, 14 días como mucho)
#
# Uso:
#   publicar-duelo <fichero.tgz>   publica el paquete (dist/, servidor/ y package.json) y reinicia
#   publicar-duelo --lista         versiones guardadas (la actual, marcada)
#   publicar-duelo --estado        estado del servicio, respuesta de /api/salud y últimas copias
#   publicar-duelo --anterior      vuelve a la versión anterior a la actual y reinicia
#   publicar-duelo --copia         copia la base ahora (lo usa duelo-magos-copia.timer cada día)
#
# Si /api/salud no responde con "juego":"duelo" y "confirmar":true en 30 s, vuelve sola a la versión de antes.
# Instalado como /usr/local/bin/publicar-duelo -> /var/www/danielmateu.es/deploy/videojuegos/publicar-duelo.sh

set -euo pipefail
export PATH=/opt/node-26/bin:/usr/sbin:/usr/bin:/sbin:/bin
cd /

BASE=/var/www/videojuegos/duelo-magos
RELEASES=$BASE/releases
SERVICIO=duelo-magos
USUARIO=duelo-magos
DB=/var/lib/duelo-magos/duelo.db
COPIAS=/var/backups/duelo-magos
SALUD=http://127.0.0.1:5290/api/salud
URL=https://danielmateu.es/videojuegos/last-of-the-wizards/
CONSERVAR=3
CONSERVAR_COPIAS=14

uso() { sed -n '10,15p' "$0" | sed 's/^# \{0,1\}//' >&2; exit 2; }
fallo() { echo "ERROR: $*" >&2; exit 1; }

actual() { [ -L "$BASE/current" ] && basename "$(readlink "$BASE/current")" || true; }
versiones() { find "$RELEASES" -mindepth 1 -maxdepth 1 -type d ! -name '.*' -printf '%f\n' | sort; }

enlazar() {   # cambio atómico: nunca hay un momento sin "current"
    ln -sfn "releases/$1" "$BASE/.current.nuevo"
    mv -Tf "$BASE/.current.nuevo" "$BASE/current"
}

sano() {
    local r=''
    for _ in $(seq 1 30); do
        r=$(curl -fsS --max-time 2 "$SALUD" 2>/dev/null) || r=''
        if [ -n "$r" ] && python3 -I -c '
import json, sys
d = json.loads(sys.argv[1])
sys.exit(0 if d.get("juego") == "duelo" and d.get("confirmar") is True else 1)' "$r" 2>/dev/null; then
            echo "En marcha: ${r:0:300}"
            return 0
        fi
        sleep 1
    done
    if [ -n "$r" ]; then echo "/api/salud no trae \"juego\":\"duelo\" y \"confirmar\":true: ${r:0:300}" >&2
    else echo "/api/salud no responde" >&2; fi
    return 1
}

arrancar() {
    systemctl reset-failed "$SERVICIO" 2>/dev/null || true
    systemctl restart "$SERVICIO" && sano && return 0
    journalctl -u "$SERVICIO" -n 25 --no-pager -o cat >&2 || true
    return 1
}

copiar_base() {   # $1 = diarias | antes-de-publicar
    local act destino tmp ficheros
    [ -f "$DB" ] || { echo "Todavía no hay base de datos: nada que copiar."; return 0; }
    act=$(actual); [ -n "$act" ] || { echo "ERROR: hay base pero ninguna versión activa con la que copiarla" >&2; return 1; }
    destino=$COPIAS/$1/$(date +%Y-%m-%d_%H%M%S)
    tmp=$COPIAS/$1/.en-curso
    rm -rf -- "$tmp"
    install -d -m 700 -o "$USUARIO" -g "$USUARIO" "$tmp"
    if ! (cd "$RELEASES/$act" && umask 077 && runuser -u "$USUARIO" -- env -i PATH="$PATH" DATOS="$DB" node servidor/copia.mjs "$tmp"); then
        rm -rf -- "$tmp"; echo "ERROR: servidor/copia.mjs ha fallado" >&2; return 1
    fi
    ficheros=$(find "$tmp" -type f -size +0 | wc -l)
    # No basta con que termine: la copia tiene que abrirse y estar entera.
    if [ "$ficheros" -eq 0 ] || ! python3 -I - "$tmp" <<'PY'
import os, sqlite3, sys
bases = 0
for raiz, _, nombres in os.walk(sys.argv[1]):
    for n in nombres:
        p = os.path.join(raiz, n)
        with open(p, 'rb') as f:
            if f.read(16) != b'SQLite format 3\0':
                continue
        c = sqlite3.connect(f'file:{p}?immutable=1', uri=True)
        if c.execute('PRAGMA integrity_check').fetchone()[0] != 'ok':
            sys.exit(f'copia dañada: {n}')
        c.close(); bases += 1
sys.exit(0 if bases else 'la copia no contiene ninguna base SQLite')
PY
    then rm -rf -- "$tmp"; echo "ERROR: la copia de la base no es válida" >&2; return 1; fi
    mv -T "$tmp" "$destino"
    # Solo se borra si la nueva ha salido bien: las 14 últimas de cada clase y nada de más de 14 días.
    find "$COPIAS/$1" -mindepth 1 -maxdepth 1 -type d ! -name '.*' | sort | head -n -"$CONSERVAR_COPIAS" | xargs -r -d '\n' rm -rf --
    find "$COPIAS" -mindepth 2 -maxdepth 2 -type d ! -name '.*' ! -path "$destino" -mmin +$((14 * 1440)) -exec rm -rf -- {} +
    echo "Copia de la base: $destino"
}

podar() {
    local act; act=$(actual)
    versiones | head -n -"$CONSERVAR" | while read -r v; do
        [ "$v" = "$act" ] && continue
        rm -rf -- "${RELEASES:?}/$v"
        echo "Borrada versión antigua: $v"
    done
}

[ "$(id -u)" = 0 ] || fallo "hay que ejecutarlo como root"
[ $# -eq 1 ] || uso
case $1 in
    --lista)
        act=$(actual)
        versiones | while read -r v; do
            tam=$(du -sh "$RELEASES/$v" | cut -f1)
            if [ "$v" = "$act" ]; then echo "* $v  ($tam)  <- actual"; else echo "  $v  ($tam)"; fi
        done
        exit 0
        ;;
    --estado)
        act=$(actual)
        echo "versión:  ${act:-ninguna publicada todavía}"
        echo "servicio: $(systemctl is-active "$SERVICIO" || true)"
        echo "salud:    $(curl -fsS --max-time 3 "$SALUD" 2>/dev/null || echo 'no responde')"
        for c in diarias antes-de-publicar; do
            echo "copias $c: $(find "$COPIAS/$c" -mindepth 1 -maxdepth 1 -type d ! -name '.*' | wc -l), la última $(find "$COPIAS/$c" -mindepth 1 -maxdepth 1 -type d ! -name '.*' -printf '%f\n' | sort | tail -n1)"
        done
        exit 0
        ;;
esac

# Nunca dos publicaciones o copias a la vez (la copia diaria espera a que acabe la publicación).
exec 9>/run/lock/publicar-duelo.lock
flock -w 300 9 || fallo "hay otra publicación en marcha"

case $1 in
    --copia)
        copiar_base diarias
        ;;
    --anterior)
        act=$(actual)
        [ -n "$act" ] || fallo "no hay ninguna versión activa"
        previa=$(versiones | grep -B1 -x -- "$act" | head -n1)
        [ -n "$previa" ] && [ "$previa" != "$act" ] || fallo "no hay una versión anterior a $act"
        copiar_base antes-de-publicar || fallo "sin copia de la base no se cambia de versión"
        enlazar "$previa"
        if arrancar; then
            echo "Activa: $previa  ->  $URL"
        else
            echo "La versión $previa no arranca bien: vuelvo a $act." >&2
            enlazar "$act"
            arrancar || fallo "tampoco arranca $act: hay que mirarlo (journalctl -u $SERVICIO)"
            fallo "sigue activa $act"
        fi
        ;;
    -*)
        uso
        ;;
    *)
        tgz=$1
        [ -f "$tgz" ] || fallo "no encuentro $tgz"
        version=$(date +%Y-%m-%d_%H%M%S)
        tmp=$RELEASES/.$version.subiendo
        cache=$(mktemp -d)
        trap 'rm -rf -- "$tmp" "$cache"; case $tgz in /tmp/duelo-magos-*.tgz) rm -f -- "$tgz";; esac' EXIT
        # Restos de subidas cortadas a medias.
        find /tmp -maxdepth 1 -type f -name 'duelo-magos-*.tgz' -mmin +120 ! -path "$tgz" -delete

        mkdir "$tmp"
        tar -xzf "$tgz" -C "$tmp" --no-same-owner --no-same-permissions --warning=no-unknown-keyword
        for f in package.json servidor/index.mjs servidor/copia.mjs dist/index.html; do
            [ -f "$tmp/$f" ] || fallo "al paquete le falta $f"
        done
        [ -z "$(find "$tmp" -type l -print -quit)" ] || fallo "el paquete trae enlaces simbólicos; no se publica"
        sobra=$(cd "$tmp" && { find . -mindepth 1 -maxdepth 1 ! -name dist ! -name servidor ! -name package.json
            find . \( -name '.env*' -o -name node_modules -o -name certs -o -path ./servidor/datos \
                -o -name '*.db' -o -name '*.db-wal' -o -name '*.pem' -o -name '*.key' \); } | sort -u | head -5)
        [ -z "$sobra" ] || fallo "el paquete trae cosas que no deben subirse: $(echo $sobra)"
        find "$tmp" \( -name 'Thumbs.db' -o -name 'desktop.ini' -o -name '.DS_Store' \) -delete

        echo "Instalando dependencias..."
        (cd "$tmp" && npm_config_cache=$cache npm_config_update_notifier=false npm install --omit=dev --ignore-scripts --no-audit --no-fund --loglevel=error)
        for d in ws nodemailer; do [ -d "$tmp/node_modules/$d" ] || fallo "no se ha instalado $d (¿está en el package.json?)"; done
        node --check "$tmp/servidor/index.mjs"
        chown -R root:root "$tmp"; chmod -R u=rwX,go=rX "$tmp"

        copiar_base antes-de-publicar || fallo "sin copia de la base no se publica"
        previa=$(actual)
        mv -T "$tmp" "$RELEASES/$version"
        enlazar "$version"
        if arrancar; then
            systemctl is-enabled --quiet "$SERVICIO" || systemctl enable --quiet "$SERVICIO"
            podar
            echo "Activa: $version  ->  $URL"
            echo "Tamaño de la versión: $(du -sh "$RELEASES/$version" | cut -f1)"
        else
            # Se guarda solo la última fallida, oculta, por si hay que mirarla; no cuenta para --anterior.
            rm -rf -- "$RELEASES/.fallida"
            if [ -n "$previa" ]; then
                echo "La versión nueva no arranca bien: vuelvo a $previa." >&2
                enlazar "$previa"
                mv -T "$RELEASES/$version" "$RELEASES/.fallida"
                arrancar || fallo "tampoco arranca $previa: hay que mirarlo (journalctl -u $SERVICIO)"
                fallo "no se ha publicado; sigue activa $previa (mira el error de arriba)"
            fi
            systemctl stop "$SERVICIO" || true
            rm -f -- "$BASE/current"
            mv -T "$RELEASES/$version" "$RELEASES/.fallida"
            fallo "no se ha publicado y no hay versión anterior (mira el error de arriba)"
        fi
        ;;
esac
