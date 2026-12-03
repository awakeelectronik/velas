#!/bin/sh
# Sube a pulsar los instaladores de la versión actual que hay en dist/escritorio/: los de Linux,
# que deja escritorio/construir.sh, y los de Windows y Mac, que trae escritorio/traer-windows-mac.sh.
# Quedan en /var/www/velas/descargas/, de donde los ofrecen la landing e instalar.html.
# Solo hace falta cuando cambia la cáscara (escritorio/); el sitio se publica con deploy.sh.
#
#   ./deploy/subir-escritorio.sh           sube los de esta versión; los de otras siguen en el servidor
#   ./deploy/subir-escritorio.sh limpiar   borra del servidor los de otras versiones. Va después de
#                                          publicar la landing y la app, cuando ya nada los enlaza.
set -eu
RAIZ="$(dirname "$(readlink -f "$0")")/.."
VERSION=$(sed -n 's/^  "version": "\(.*\)",$/\1/p' "$RAIZ/escritorio/tauri.conf.json")
[ -n "$VERSION" ] || { echo "no encuentro la versión en escritorio/tauri.conf.json"; exit 1; }
cd "$RAIZ/dist/escritorio"
# Los cinco instaladores de esta versión, y solo esos: lo que quede de otra versión no se sube.
ARCHIVOS="Velas_${VERSION}_amd64.deb Velas-${VERSION}-1.x86_64.rpm Velas_${VERSION}_amd64.AppImage Velas_${VERSION}_x64-setup.exe Velas_${VERSION}_universal.dmg"
if [ "${1:-}" = limpiar ]; then
  # shellcheck disable=SC2086
  ssh pulsar sh -s -- $ARCHIVOS <<'EOF'
cd /var/www/velas/descargas || exit 1
for f in Velas[_-]*; do
  [ -f "$f" ] || continue
  queda=
  for a in "$@"; do [ "$f" = "$a" ] && queda=1; done
  [ -n "$queda" ] || { rm -f -- "$f"; echo "borrado del servidor: $f"; }
done
EOF
  exit 0
fi
for f in $ARCHIVOS; do
  [ -f "$f" ] || { echo "falta dist/escritorio/$f (construir.sh para Linux, traer-windows-mac.sh para Windows y Mac)"; exit 1; }
done
# shellcheck disable=SC2086  # los nombres no llevan espacios
sha256sum $ARCHIVOS > SHA256SUMS
# shellcheck disable=SC2086
tar cf - $ARCHIVOS SHA256SUMS \
  | ssh pulsar 'mkdir -p /var/www/velas/descargas && tar xf - -C /var/www/velas/descargas --no-same-owner && chmod -R a+rX /var/www/velas/descargas'
echo "subido: https://velas.micapi.com/descargas/"
cat SHA256SUMS
