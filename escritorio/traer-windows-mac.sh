#!/bin/sh
# Trae a dist/escritorio/ los instaladores de Windows (.exe) y Mac (.dmg) que compiló GitHub
# (.github/workflows/escritorio.yml). Sin argumento usa la última corrida terminada bien de las que
# son para publicar: las lanzadas a mano o por una etiqueta escritorio-v*. Las de ramas ci/… son
# de prueba y solo se traen pidiéndolas por su número: ./escritorio/traer-windows-mac.sh 123456789
# Las capturas que deja la prueba de cada sistema quedan en dist/escritorio/capturas/.
set -eu
cd "$(dirname "$(readlink -f "$0")")/.."
REPO="${VELAS_REPO:-awakeelectronik/velas}"
RUN="${1:-$(gh run list --repo "$REPO" --workflow Escritorio --status success --limit 30 --json databaseId,event,headBranch \
  --jq '[.[] | select(.event == "workflow_dispatch" or (.headBranch | startswith("escritorio-v")))][0].databaseId // empty')}"
[ -n "$RUN" ] || { echo "no hay ninguna corrida de Escritorio para publicar terminada bien en $REPO"; exit 1; }
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
gh run download "$RUN" --repo "$REPO" --dir "$TMP"
ls "$TMP"/velas-Windows/salida/*-setup.exe >/dev/null 2>&1 || { echo "la corrida $RUN no trae el instalador de Windows"; exit 1; }
ls "$TMP"/velas-Mac/salida/*.dmg >/dev/null 2>&1 || { echo "la corrida $RUN no trae el instalador de Mac"; exit 1; }
mkdir -p dist/escritorio/capturas
cp "$TMP"/velas-Windows/salida/*-setup.exe "$TMP"/velas-Mac/salida/*.dmg dist/escritorio/
cp "$TMP"/velas-*/capturas/*.png dist/escritorio/capturas/ 2>/dev/null || true
echo "corrida $RUN de $REPO ($(gh run view "$RUN" --repo "$REPO" --json headSha,headBranch --jq '.headBranch + " " + .headSha[0:7]')):"
ls -lh dist/escritorio/*.exe dist/escritorio/*.dmg
