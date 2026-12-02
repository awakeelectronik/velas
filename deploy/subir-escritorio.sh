#!/bin/sh
# Sube a pulsar los instaladores de Linux que deja escritorio/construir.sh en dist/escritorio/:
# quedan en /var/www/velas/descargas/, que es de donde los ofrece instalar.html.
# Solo hace falta cuando cambia la cáscara (escritorio/); el sitio se publica con deploy.sh.
set -eu
cd "$(dirname "$(readlink -f "$0")")/../dist/escritorio"
ls ./*.deb ./*.rpm ./*.AppImage >/dev/null
sha256sum ./*.deb ./*.rpm ./*.AppImage | sed 's# \./# #' > SHA256SUMS
tar cf - ./*.deb ./*.rpm ./*.AppImage SHA256SUMS \
  | ssh pulsar 'mkdir -p /var/www/velas/descargas && tar xf - -C /var/www/velas/descargas --no-same-owner && chmod -R a+rX /var/www/velas/descargas'
echo "subido: https://velas.andino.trade/descargas/"
cat SHA256SUMS
