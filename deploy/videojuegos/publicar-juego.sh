#!/usr/bin/env bash
# publicar-juego: publica y gestiona las versiones de los videojuegos web (05/12/2026).
#
# Cada juego es una web estática (Vite) que se compila en el PC de Dani y se sube aquí:
#   /var/www/videojuegos/<juego>/releases/<AAAA-MM-DD_HHMMSS>/   una carpeta por versión
#   /var/www/videojuegos/<juego>/current -> releases/<la publicada>
# nginx sirve "current" en https://danielmateu.es/videojuegos/<juego>/ (snippet videojuegos.conf).
#
# Uso:
#   publicar-juego <juego> <fichero.tgz>    publica el .tgz (contenido de dist/) y lo deja como actual
#   publicar-juego <juego> --lista          versiones guardadas (la actual, marcada)
#   publicar-juego <juego> --anterior       vuelve a la versión anterior a la actual
#   publicar-juego <juego> --version <v>    activa una versión concreta de la lista
#   publicar-juego <juego> --compartir      añade a la versión actual la vista previa de <juego>/compartir/
#
# Se guardan las 3 últimas versiones (y siempre la actual). Instalado como
# /usr/local/bin/publicar-juego -> /var/www/danielmateu.es/deploy/videojuegos/publicar-juego.sh

set -euo pipefail

BASE=/var/www/videojuegos
CONSERVAR=3

uso() { sed -n '9,14p' "$0" | sed 's/^# \{0,1\}//' >&2; exit 2; }
fallo() { echo "ERROR: $*" >&2; exit 1; }

[ $# -ge 2 ] || uso
juego=$1; accion=$2
[[ $juego =~ ^[a-z0-9][a-z0-9-]{0,40}$ ]] || fallo "nombre de juego no válido: $juego"
[ "$juego" != duelo-magos ] && [ "$juego" != last-of-the-wizards ] || fallo "LAST OF THE WIZARDS no es estático: se publica con publicar-duelo"

dir=$BASE/$juego
releases=$dir/releases
url="https://danielmateu.es/videojuegos/$juego/"

actual() { [ -L "$dir/current" ] && basename "$(readlink "$dir/current")" || true; }
versiones() { [ -d "$releases" ] && find "$releases" -mindepth 1 -maxdepth 1 -type d ! -name '.*' -printf '%f\n' | sort || true; }

activar() {
    local v=$1
    [ -f "$releases/$v/index.html" ] || fallo "la versión $v no existe o no tiene index.html"
    # Cambio atómico del enlace: nunca hay un momento sin "current".
    ln -sfn "releases/$v" "$dir/.current.nuevo"
    mv -Tf "$dir/.current.nuevo" "$dir/current"
    echo "Activa: $v  ->  $url"
}

# Vista previa al compartir el enlace (WhatsApp, redes): si existe <juego>/compartir/meta.html,
# las imágenes de compartir/ van a la raíz de la versión y meta.html se mete en el <head>,
# salvo que el juego ya traiga su propio og:image. compartir/ está fuera de releases/, así
# que sobrevive a cada `npm run deploy` del PC.
compartir() {
    local v=$1
    [ -f "$dir/compartir/meta.html" ] || return 0
    find "$dir/compartir" -maxdepth 1 -type f \( -iname '*.jpg' -o -iname '*.png' -o -iname '*.webp' \) -exec cp -t "$v" {} +
    grep -q 'og:image' "$v/index.html" && return 0
    python3 -I - "$v/index.html" "$dir/compartir/meta.html" <<'PY'
import sys
html_path, meta_path = sys.argv[1], sys.argv[2]
html = open(html_path, encoding='utf-8').read()
meta = open(meta_path, encoding='utf-8').read().strip()
i = html.lower().find('</head>')
if i == -1:
    sys.exit('index.html sin </head>: no se añade la vista previa')
open(html_path, 'w', encoding='utf-8').write(html[:i] + meta + '\n' + html[i:])
PY
    echo "Vista previa para compartir añadida"
}

podar() {
    local act; act=$(actual)
    versiones | head -n -"$CONSERVAR" | while read -r v; do
        [ "$v" = "$act" ] && continue
        rm -rf -- "${releases:?}/$v"
        echo "Borrada versión antigua: $v"
    done
}

case $accion in
    --lista)
        act=$(actual)
        versiones | while read -r v; do
            tam=$(du -sh --exclude='*.gz' "$releases/$v" | cut -f1)
            if [ "$v" = "$act" ]; then echo "* $v  ($tam)  <- actual"; else echo "  $v  ($tam)"; fi
        done
        ;;
    --anterior)
        act=$(actual)
        [ -n "$act" ] || fallo "no hay ninguna versión activa"
        previa=$(versiones | grep -B1 -x -- "$act" | head -n1)
        [ -n "$previa" ] && [ "$previa" != "$act" ] || fallo "no hay una versión anterior a $act"
        activar "$previa"
        ;;
    --version)
        [ $# -ge 3 ] || uso
        activar "$3"
        ;;
    --compartir)
        act=$(actual)
        [ -n "$act" ] || fallo "no hay ninguna versión activa"
        compartir "$releases/$act"
        gzip -9 -n -k -f -- "$releases/$act/index.html"
        chmod -R u=rwX,go=rX "$releases/$act"
        ;;
    -*)
        uso
        ;;
    *)
        tgz=$accion
        [ -f "$tgz" ] || fallo "no encuentro $tgz"
        mkdir -p "$releases"
        version=$(date +%Y-%m-%d_%H%M%S)
        tmp=$releases/.$version.subiendo        # oculta: nginx no sirve rutas con /.
        trap 'rm -rf -- "$tmp"' EXIT
        mkdir "$tmp"
        tar -xzf "$tgz" -C "$tmp" --no-same-owner --no-same-permissions --warning=no-unknown-keyword
        [ -f "$tmp/index.html" ] || fallo "el paquete no tiene index.html en la raíz (¿es el contenido de dist/?)"
        if [ -n "$(find "$tmp" -type l -print -quit)" ]; then
            fallo "el paquete trae enlaces simbólicos; no se publica"
        fi
        # Fuera ficheros de sistema que se cuelan desde Windows/macOS.
        find "$tmp" \( -name 'Thumbs.db' -o -name 'desktop.ini' -o -name '.DS_Store' \) -delete
        compartir "$tmp"
        # Copia comprimida al lado de cada fichero de texto o 3D: nginx la sirve
        # tal cual (gzip_static) sin comprimir en cada visita.
        find "$tmp" -type f -size +1k \( -iname '*.js' -o -iname '*.mjs' -o -iname '*.css' -o -iname '*.html' \
            -o -iname '*.json' -o -iname '*.txt' -o -iname '*.svg' -o -iname '*.glb' -o -iname '*.gltf' \
            -o -iname '*.bin' -o -iname '*.wasm' -o -iname '*.obj' -o -iname '*.ktx2' -o -iname '*.hdr' \
            -o -iname '*.wav' \) -print0 |
            while IFS= read -r -d '' f; do
                gzip -9 -n -k -f -- "$f"
                # Si comprimido no gana al menos un 5 %, no merece la pena.
                if [ $(( $(stat -c%s "$f.gz") * 100 )) -gt $(( $(stat -c%s "$f") * 95 )) ]; then rm -f -- "$f.gz"; fi
            done
        chmod -R u=rwX,go=rX "$tmp"
        mv -T "$tmp" "$releases/$version"
        trap - EXIT
        activar "$version"
        podar
        rm -f -- "$tgz"
        echo "Tamaño de la versión: $(du -sh --exclude='*.gz' "$releases/$version" | cut -f1)"
        ;;
esac
