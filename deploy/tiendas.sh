#!/bin/sh
# Enciende los botones de las tiendas cuando su ficha ya está publicada. Mira si responden la de
# Microsoft Store y la de Google Play y, para cada una que ya exista, pone su dirección en TIENDAS
# de landing/landing.js y de instalar.html (mientras está vacía, las páginas dicen «en revisión»).
# No publica: después van las pruebas y ./deploy/deploy.sh && ./deploy/landing.sh.
set -eu
cd "$(dirname "$(readlink -f "$0")")/.."
WINDOWS="${TIENDA_WINDOWS:-https://apps.microsoft.com/detail/9N6BXXMV1015}"
ANDROID="${TIENDA_ANDROID:-https://play.google.com/store/apps/details?id=com.micapi.velas}"
vive() { [ "$(curl -s -L -o /dev/null -m 20 -A 'Mozilla/5.0' -w '%{http_code}' "$1")" = 200 ]; }
w=''; a=''
if vive "$WINDOWS"; then w=$WINDOWS; echo "Microsoft Store: publicada"; else echo "Microsoft Store: todavía no responde"; fi
if vive "$ANDROID"; then a=$ANDROID; echo "Google Play: publicada"; else echo "Google Play: todavía no responde"; fi
python3 - "$w" "$a" landing/landing.js instalar.html <<'PY'
import re, sys
w, a, archivos = sys.argv[1], sys.argv[2], sys.argv[3:]
patron = re.compile(r"const TIENDAS = \{ windows: '([^']*)', android: '([^']*)' \};")
cambio = False
for ruta in archivos:
    texto = open(ruta, encoding='utf-8').read()
    m = patron.search(texto)
    if not m:
        sys.exit(f'no encuentro TIENDAS en {ruta}')
    nuevo = f"const TIENDAS = {{ windows: '{w or m.group(1)}', android: '{a or m.group(2)}' }};"
    if nuevo != m.group(0):
        open(ruta, 'w', encoding='utf-8').write(texto[:m.start()] + nuevo + texto[m.end():])
        cambio = True
        print(f'{ruta}: {nuevo}')
print('Ahora: node test/ui/landing.mjs && node test/ui/instalar.mjs && ./deploy/deploy.sh && ./deploy/landing.sh' if cambio else 'Nada que cambiar.')
PY
