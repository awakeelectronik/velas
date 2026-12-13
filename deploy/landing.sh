#!/bin/sh
# Publica la landing (landing/ más privacidad.html) en pulsar: /var/www/velas-landing, que nginx
# sirve en https://velas.micapi.com. Si el sitio de nginx del servidor no es el de
# deploy/nginx-velas.micapi.com.conf, lo instala: guarda el anterior al lado (.anterior), prueba
# la configuración completa y recarga; si la prueba falla, devuelve el anterior y no recarga.
#
# Antes de subir regenera con deploy/paginas.mjs las páginas que salen de cambios.json (cambios.html,
# en/changelog.html, sitemap.xml y llms.txt), y revisa que exista lo que la página enlaza: los instaladores ya publicados
# (./deploy/subir-escritorio.sh) y el repositorio público, con este código en su rama main.
# SIN_REVISAR=1 se salta esa revisión. Al final comprueba que la landing responda y que la app
# siga en /app/ y en awakesoft.tech, que van en el mismo archivo de nginx.
set -eu
cd "$(dirname "$(readlink -f "$0")")/.."
SITIO=https://velas.micapi.com
CONF=/etc/nginx/sites-available/velas.micapi.com

if [ -z "${SIN_REVISAR:-}" ]; then
  for f in $(grep -o 'href="descargas/[^"]*"' landing/index.html | cut -d'"' -f2 | sort -u); do
    curl -fsSI -m 20 -o /dev/null "$SITIO/$f" \
      || { echo "falta publicar $f: corre ./deploy/subir-escritorio.sh"; exit 1; }
  done
  curl -fsS -m 20 -o /dev/null https://raw.githubusercontent.com/awakeelectronik/velas/main/landing/landing.js \
    || { echo "el repositorio que enlaza la landing todavía no es público, o su rama main no trae este código"; exit 1; }
fi

node deploy/paginas.mjs >/dev/null   # cambios, sitemap y llms.txt al día desde cambios.json
tar czf - -C landing . -C .. privacidad.html \
  | ssh pulsar 'mkdir -p /var/www/velas-landing && tar xzf - -C /var/www/velas-landing --no-same-owner --no-overwrite-dir && chmod -R a+rX /var/www/velas-landing'

if ! ssh pulsar "cmp -s - $CONF" < deploy/nginx-velas.micapi.com.conf; then
  ssh pulsar "cat > $CONF.nuevo" < deploy/nginx-velas.micapi.com.conf
  ssh pulsar "set -e
    cp -p $CONF $CONF.anterior
    mv $CONF.nuevo $CONF
    if nginx -t 2>/tmp/nginx-t-velas.txt; then
      systemctl reload nginx
      echo 'nginx: sitio velas.micapi.com actualizado y recargado'
    else
      cat /tmp/nginx-t-velas.txt
      cp -p $CONF.anterior $CONF
      echo 'nginx -t falló: quedó el sitio anterior, sin recargar'
      exit 1
    fi"
fi

# (a una variable y no por tubería: grep -q corta la lectura y curl se queja)
pagina=$(curl -fsS -m 20 "$SITIO/") || pagina=
case "$pagina" in *'<title>Velas: gráficas de velas gratis'*) ;;
  *) echo "se subió, pero $SITIO/ no responde con la landing"; exit 1 ;; esac
for app in "$SITIO/app/" https://awakesoft.tech/; do
  pagina=$(curl -fsS -m 20 "$app") || pagina=
  case "$pagina" in *'<title>Velas</title>'*) ;;
    *) echo "ojo: $app dejó de servir la app; el sitio anterior está en $CONF.anterior"; exit 1 ;; esac
done
# IndexNow (Bing, Yandex, Seznam…): avisa que cambiaron las páginas del sitemap. La llave es pública
# a propósito: el archivo landing/<llave>.txt prueba que el aviso sale del dueño del sitio.
LLAVE=$(basename "$(ls landing/*.txt | grep -E '/[0-9a-f]{32}\.txt$' | head -n1)" .txt)
URLS=$(grep -o '<loc>[^<]*</loc>' landing/sitemap.xml | sed 's/<[^>]*>//g; s/.*/"&"/' | paste -sd, -)
codigo=$(curl -sS -m 20 -o /dev/null -w '%{http_code}' -H 'Content-Type: application/json; charset=utf-8' \
  -d "{\"host\":\"velas.micapi.com\",\"key\":\"$LLAVE\",\"keyLocation\":\"$SITIO/$LLAVE.txt\",\"urlList\":[$URLS]}" \
  https://api.indexnow.org/indexnow) || codigo=error
case "$codigo" in 200|202) echo "IndexNow: avisado ($codigo)" ;; *) echo "ojo: IndexNow respondió $codigo (lo publicado queda igual)" ;; esac
echo "publicado: $SITIO/"
