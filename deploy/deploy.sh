#!/bin/sh
# Publica Velas en pulsar: estáticos a /var/www/velas, API a /opt/velas. Correr desde cualquier parte.
# La primera instalación (unit de systemd y nginx) está en README.md, sección "Servidor".
set -eu
cd "$(dirname "$(readlink -f "$0")")/.."
node --test test/indicators.test.cjs >/dev/null
(cd server && python3 -m unittest -q 2>/dev/null)
tar czf - index.html privacidad.html instalar.html mudanza.html app.js i18n.js indicators.js sw.js manifest.webmanifest icon.svg icons vendor assetlinks.json \
  | ssh pulsar 'mkdir -p /var/www/velas && tar xzf - -C /var/www/velas --no-same-owner && chmod -R a+rX /var/www/velas'
if ! ssh pulsar 'cmp -s - /opt/velas/velas_api.py' < server/velas_api.py; then
  ssh pulsar 'mkdir -p /opt/velas && cat > /opt/velas/velas_api.py && chmod 644 /opt/velas/velas_api.py && systemctl restart velas-api' < server/velas_api.py
  echo "API actualizada y reiniciada"
fi
echo "publicado: https://velas.micapi.com/app/ y https://velas.andino.trade/"
