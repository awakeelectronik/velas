#!/bin/sh
# Arma el paquete de Velas para Microsoft Store con el servicio de PWABuilder (el mismo que usa
# https://www.pwabuilder.com) y lo deja en dist/tienda-windows/paquete/. A la Store se suben
# contenido/Velas.msixbundle y contenido/Velas.classic.appxbundle; lo demás es para probar en un PC.
#
# La identidad es la del producto en el Centro de partners (Administración de productos →
# Identidad del producto) y no cambia nunca. La dirección sí va dentro del paquete: cambiarla es
# otro envío, y como lo guardado es de cada dirección, abre con ?tienda= para traerlo (app.js, «Mudanza»).
#
# Solo hace falta otro paquete si cambia el nombre, el ícono o la dirección: el sitio se actualiza
# solo. Cada envío pide una versión mayor que la anterior, y el paquete clásico (Windows 10 viejos)
# lleva la inmediatamente menor, así que se sube de dos en dos: 1.0.1, 1.0.3, 1.0.5…
#   ./escritorio/paquete-windows.sh 1.0.3
set -eu
VERSION="${1:-1.0.1}"
SITIO="${VELAS_SITIO:-https://velas.micapi.com/app/}"
OUT="${SALIDA:-$(dirname "$(readlink -f "$0")")/../dist/tienda-windows/paquete}"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

curl -fsS -m 30 "${SITIO}manifest.webmanifest" -o "$TMP/manifest.json"
python3 - "$TMP" "$SITIO" "$VERSION" <<'EOF'
import json, sys
tmp, sitio, version = sys.argv[1:4]
mayor, menor, parche = (int(x) for x in version.split('.'))
if parche < 1:
    sys.exit('la versión debe terminar en 1 o más: el paquete clásico lleva la anterior')
clasica = f'{mayor}.{menor}.{parche - 1}'
manifiesto = json.load(open(tmp + '/manifest.json', encoding='utf-8'))
# Abre con ?tienda=: la primera vez trae lo guardado en velas.andino.trade (app.js, «Mudanza»).
inicio = sitio + '?tienda=windows'
manifiesto['start_url'] = inicio
json.dump({
    'name': manifiesto.get('short_name') or manifiesto['name'],
    'packageId': 'MiCapiS.A.S.Velas',
    'url': inicio,  # el servicio toma de aquí el start-url del paquete (startUrl lo ignora)
    'startUrl': inicio,
    'version': version,
    'allowSigning': True,
    'publisher': {'displayName': 'MiCapi S.A.S.',
                  'commonName': 'CN=E7238839-3348-4477-8760-88234FB47CD1'},
    'generateModernPackage': True,
    'classicPackage': {'generate': True, 'version': clasica, 'url': inicio},
    'edgeHtmlPackage': {'generate': False},
    'manifestUrl': sitio + 'manifest.webmanifest',
    'manifest': manifiesto,
    'images': {'baseImage': sitio + 'icons/icon-512.png', 'backgroundColor': 'transparent', 'padding': 0},
    'resourceLanguage': manifiesto.get('lang') or 'es',
    'enableWebAppWidgets': False,
    'extensions': 'appurihandler',
}, open(tmp + '/opciones.json', 'w', encoding='utf-8'), ensure_ascii=False)
EOF

mkdir -p "$OUT"
curl -fsS -m 300 -H 'content-type: application/json' --data-binary @"$TMP/opciones.json" \
  -o "$OUT/Velas-windows.zip" https://pwabuilder-windows-docker.azurewebsites.net/msix/generatezip
rm -rf "$OUT/contenido"
mkdir "$OUT/contenido"
# El .zip trae rutas con barra invertida: unzip lo avisa y sale con 1 aunque extrae bien.
unzip -q -o "$OUT/Velas-windows.zip" -d "$OUT/contenido" || [ $? -eq 1 ]
ls "$OUT/contenido/Velas.msixbundle" "$OUT/contenido/Velas.classic.appxbundle" >/dev/null
echo "paquete $VERSION para $SITIO en $OUT/contenido"
