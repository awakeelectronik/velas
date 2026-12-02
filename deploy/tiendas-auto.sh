#!/bin/sh
# Enciende solo los botones de las tiendas cuando Google Play y Microsoft Store aprueben la app.
#
#   ./deploy/tiendas-auto.sh instalar   deja un temporizador de systemd (de usuario) que corre esto cada hora
#   ./deploy/tiendas-auto.sh quitar     lo quita
#   ./deploy/tiendas-auto.sh            una pasada (es lo que corre el temporizador)
#
# Cada pasada: si la ficha de alguna tienda ya responde (deploy/tiendas.sh), pone su dirección en
# las páginas, corre sus pruebas, publica la app y la landing, comprueba lo publicado y sube el
# commit. Si algo falla, devuelve los archivos a como estaban y lo intenta en la próxima pasada.
# Con las dos tiendas encendidas, el temporizador se desactiva solo.
# No toca nada si el repositorio no está en main y limpio: ahí hay alguien trabajando.
# Registro: journalctl --user -u velas-tiendas
set -eu
RAIZ="$(dirname "$(readlink -f "$0")")/.."
UNIDADES="${XDG_CONFIG_HOME:-$HOME/.config}/systemd/user"
cd "$RAIZ"

avisar() { echo "$1"; command -v notify-send >/dev/null 2>&1 && notify-send "Velas" "$1" 2>/dev/null || true; }

case "${1:-}" in
  instalar)
    mkdir -p "$UNIDADES"
    cat > "$UNIDADES/velas-tiendas.service" <<EOF
[Unit]
Description=Velas: enciende los botones de las tiendas cuando aprueben la app

[Service]
Type=oneshot
ExecStart=$(readlink -f "$0")
Environment=PATH=$HOME/.local/bin:/usr/local/bin:/usr/bin:/bin
EOF
    cat > "$UNIDADES/velas-tiendas.timer" <<EOF
[Unit]
Description=Velas: revisa cada hora si las tiendas ya aprobaron la app

[Timer]
OnCalendar=hourly
RandomizedDelaySec=300
Persistent=true

[Install]
WantedBy=timers.target
EOF
    systemctl --user daemon-reload
    systemctl --user enable --now velas-tiendas.timer
    systemctl --user list-timers velas-tiendas.timer --no-pager
    exit 0 ;;
  quitar)
    systemctl --user disable --now velas-tiendas.timer 2>/dev/null || true
    rm -f "$UNIDADES/velas-tiendas.service" "$UNIDADES/velas-tiendas.timer"
    systemctl --user daemon-reload
    echo "temporizador quitado"
    exit 0 ;;
  '') ;;
  *) echo "uso: $0 [instalar|quitar]"; exit 2 ;;
esac

encendidas() { grep -c "const TIENDAS = { windows: '[^']\\+', android: '[^']\\+' };" landing/landing.js || true; }
terminar_si_estan_las_dos() {
  if [ "$(encendidas)" = 1 ]; then
    systemctl --user disable --now velas-tiendas.timer 2>/dev/null || true
    echo "las dos tiendas ya están encendidas: temporizador desactivado"
  fi
}

if [ "$(git rev-parse --abbrev-ref HEAD)" != main ] || [ -n "$(git status --porcelain)" ]; then
  echo "el repositorio no está en main y limpio: no toco nada en esta pasada"
  exit 0
fi

./deploy/tiendas.sh
if [ -z "$(git status --porcelain)" ]; then
  terminar_si_estan_las_dos
  exit 0
fi

deshacer() { git checkout -- landing/landing.js instalar.html; avisar "Velas: $1. No se publicó; se reintenta en una hora."; exit 1; }
node test/ui/landing.mjs >/dev/null 2>&1 || deshacer "falló la prueba de la landing con el botón de la tienda"
node test/ui/instalar.mjs >/dev/null 2>&1 || deshacer "falló la prueba de instalar.html con el botón de la tienda"
if [ -n "${VELAS_ENSAYO:-}" ]; then # para probar este guion sin publicar: llega hasta aquí y deshace
  git checkout -- landing/landing.js instalar.html
  echo "ensayo: las pruebas pasan; aquí publicaría la app y la landing y subiría el commit"
  exit 0
fi
./deploy/deploy.sh || deshacer "no se pudo publicar la app"
./deploy/landing.sh || deshacer "no se pudo publicar la landing"

git add landing/landing.js instalar.html
git commit -q -m "Tiendas: se enciende el botón de la que ya tiene ficha publicada

$(grep -o "const TIENDAS = .*;" landing/landing.js)"
git push -q origin main || echo "ojo: el commit quedó en local, sin subir"
VELAS_LANDING_URL=https://velas.micapi.com/ node test/ui/landing.mjs >/dev/null 2>&1 \
  || avisar "Velas: se publicó el botón de la tienda, pero la prueba de lo publicado falló: revisar"
avisar "Velas: ya está en una tienda nueva y la landing lo muestra."
terminar_si_estan_las_dos
