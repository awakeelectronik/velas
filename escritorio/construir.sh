#!/bin/sh
# Compila los instaladores de Linux dentro de Docker y los deja en dist/escritorio/.
# No instala nada en este PC. La primera vez tarda (baja Ubuntu, Rust y compila); después, poco.
# Con VELAS_SITIO=https://… la app abre esa dirección en vez de la de producción.
set -eu
cd "$(dirname "$(readlink -f "$0")")"
OUT=../dist/escritorio
docker build --target pruebas . # las pruebas de la cáscara: si fallan, no compila
rm -rf "$OUT" && mkdir -p "$OUT"
docker build --build-arg "VELAS_SITIO=${VELAS_SITIO:-}" --target out --output "type=local,dest=$OUT" .
# Cargo.lock fija las versiones de las dependencias y va al repo. Cargo solo lo toca si cambia
# Cargo.toml (por ejemplo, al subir la versión).
mv "$OUT/Cargo.lock" Cargo.lock
ls -lh "$OUT"
