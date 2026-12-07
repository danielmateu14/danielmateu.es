#!/usr/bin/env bash
# clave-correo-juego: pone la clave de envío de correos de SAN PALMERAS sin que pase por el chat,
# el repositorio ni los registros (07/12/2026).
#
# El servicio san-palmeras-salas lee /etc/san-palmeras-salas/correo.env (root, 600) con
# MAIL_FROM, BASE_URL y la clave: RESEND_API_KEY=re_... (recomendado) o SMTP_URL=smtps://...
#
# Uso (desde el PC):
#   ssh -t Portfolio clave-correo-juego             pide la clave sin mostrarla, la guarda, reinicia y manda una prueba
#   ssh -t Portfolio clave-correo-juego --prueba    solo manda un correo de prueba
#   ssh Portfolio clave-correo-juego --estado       qué hay configurado (nunca enseña la clave)
#
# Instalado como /usr/local/bin/clave-correo-juego -> /var/www/danielmateu.es/deploy/videojuegos/clave-correo-juego.sh

set -euo pipefail
umask 077

ENV=/etc/san-palmeras-salas/correo.env
SERVICIO=san-palmeras-salas

fallo() { echo "ERROR: $*" >&2; exit 1; }
[ "$(id -u)" = 0 ] || fallo "hay que ejecutarlo como root"
[ -f "$ENV" ] || fallo "no existe $ENV"

valor() { grep -E "^$1=" "$ENV" | tail -n1 | cut -d= -f2- | sed -E 's/^"(.*)"$/\1/'; }

estado() {
    echo "Remitente: $(valor MAIL_FROM)"
    if grep -q '^RESEND_API_KEY=.' "$ENV"; then echo "Envío: Resend (clave puesta)"
    elif grep -q '^SMTP_URL=.' "$ENV"; then echo "Envío: SMTP por $(valor SMTP_URL | sed -E 's#^(smtps?)://[^@]*@#\1://#')"
    else echo "Envío: NINGUNO (los correos se quedan en /var/lib/san-palmeras/salas/correos/)"; fi
}

prueba() {
    local para
    read -rp "Correo al que mando la prueba: " para
    [[ $para =~ ^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$ ]] || fallo "correo no válido"
    # Las variables van al proceso por el entorno, nunca por la línea de órdenes (no salen en ps ni en registros).
    ( set -a; . "$ENV"; set +a; PARA=$para python3 -I - ) <<'PY'
import json, os, smtplib, ssl, sys, urllib.parse, urllib.request
from email.message import EmailMessage
para, de = os.environ['PARA'], os.environ.get('MAIL_FROM', '')
asunto = 'Prueba de correo de SAN PALMERAS'
texto = 'Si te llega este correo, el servidor del juego ya puede mandar los avisos de las cuentas.'
try:
    if os.environ.get('RESEND_API_KEY'):
        req = urllib.request.Request('https://api.resend.com/emails', method='POST',
            data=json.dumps({'from': de, 'to': [para], 'subject': asunto, 'text': texto}).encode(),
            headers={'Authorization': 'Bearer ' + os.environ['RESEND_API_KEY'], 'Content-Type': 'application/json',
                     'User-Agent': 'san-palmeras-salas'})
        with urllib.request.urlopen(req, timeout=20) as r:
            print('Enviado por Resend (id ' + json.load(r).get('id', '?') + ')')
    elif os.environ.get('SMTP_URL'):
        u = urllib.parse.urlsplit(os.environ['SMTP_URL'])
        m = EmailMessage(); m['From'] = de; m['To'] = para; m['Subject'] = asunto; m.set_content(texto)
        if u.scheme == 'smtps':
            s = smtplib.SMTP_SSL(u.hostname, u.port or 465, context=ssl.create_default_context(), timeout=20)
        else:
            s = smtplib.SMTP(u.hostname, u.port or 587, timeout=20); s.starttls(context=ssl.create_default_context())
        s.login(urllib.parse.unquote(u.username or ''), urllib.parse.unquote(u.password or ''))
        s.send_message(m); s.quit(); print('Enviado por SMTP (' + u.hostname + ')')
    else:
        sys.exit('No hay clave puesta: no se puede mandar la prueba.')
except urllib.error.HTTPError as e:
    sys.exit('No se pudo mandar: Resend respondió ' + str(e.code) + ' ' + e.read().decode()[:300])
except Exception as e:
    sys.exit('No se pudo mandar: ' + type(e).__name__ + ' ' + str(e)[:300])
PY
    echo "Mira la bandeja de entrada de $para (y la de spam)."
}

case ${1:-} in
    --estado) estado; exit 0 ;;
    --prueba) prueba; exit 0 ;;
    "") ;;
    *) sed -n '8,11p' "$0" | sed 's/^# \{0,1\}//' >&2; exit 2 ;;
esac

echo "Pega la clave de Resend (empieza por re_) o la URL SMTP (smtps://...). No se verá al escribir."
read -rsp "Clave: " clave; echo
clave=$(printf '%s' "$clave" | tr -d '[:space:]')
case $clave in
    re_?*) var=RESEND_API_KEY ;;
    smtp://?*|smtps://?*) var=SMTP_URL ;;
    *) fallo "no parece una clave de Resend (re_...) ni una URL SMTP (smtps://...); no he cambiado nada" ;;
esac

actual=$(valor MAIL_FROM)
read -rp "Remitente [$actual]: " de
de=${de:-$actual}
[[ $de == *@*.* ]] || fallo "remitente no válido"

nuevo=$(mktemp "$ENV.XXXXXX")
grep -v -E '^(RESEND_API_KEY|SMTP_URL|MAIL_FROM)=' "$ENV" > "$nuevo" || true
printf 'MAIL_FROM="%s"\n%s=%s\n' "$de" "$var" "$clave" >> "$nuevo"
chmod 600 "$nuevo"; chown root:root "$nuevo"
mv -f "$nuevo" "$ENV"
unset clave

# Si está en marcha se reinicia para que lea la clave; si está parado, la leerá al arrancar.
systemctl try-restart "$SERVICIO"
echo "Guardado en $ENV (solo lo lee root)."
estado
prueba
