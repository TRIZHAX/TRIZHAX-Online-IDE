#!/usr/bin/env bash
set -euo pipefail

MODE="${TX_MODE:-cli}"
ENTRY="${TX_ENTRY:-main.py}"
LANG_ID="${TX_LANGUAGE:-python}"
NOVNC_PORT="${TX_NOVNC_PORT:-6080}"
VNC_PORT="${TX_VNC_PORT:-5900}"

if [ "$MODE" = "gui" ]; then
  export DISPLAY=:99
  Xvfb :99 -screen 0 1024x720x24 -ac +extension GLX +render -noreset >/tmp/xvfb.log 2>&1 &
  sleep 0.6
  fluxbox >/tmp/fluxbox.log 2>&1 &
  x11vnc -display :99 -forever -shared -nopw -rfbport "$VNC_PORT" -listen 127.0.0.1 >/tmp/x11vnc.log 2>&1 &
  websockify --web /usr/share/novnc "0.0.0.0:${NOVNC_PORT}" "127.0.0.1:${VNC_PORT}" >/tmp/novnc.log 2>&1 &
  sleep 0.6
fi

case "$LANG_ID" in
  python)
    exec python3 -u "$ENTRY"
    ;;
  nodejs|javascript)
    exec node "$ENTRY"
    ;;
  c)
    gcc -O2 -Wall "$ENTRY" -o /tmp/runtime/app && exec /tmp/runtime/app
    ;;
  cpp)
    g++ -std=c++17 -O2 -Wall "$ENTRY" -o /tmp/runtime/app && exec /tmp/runtime/app
    ;;
  java)
    javac -d /tmp/runtime "$ENTRY"
    CLASS_NAME="$(basename "$ENTRY" .java)"
    exec java -cp /tmp/runtime "$CLASS_NAME"
    ;;
  php)
    exec php "$ENTRY"
    ;;
  ruby)
    exec ruby "$ENTRY"
    ;;
  go)
    exec go run "$ENTRY"
    ;;
  bash)
    exec bash "$ENTRY"
    ;;
  *)
    echo "Unsupported language in default sandbox image: $LANG_ID" >&2
    exit 2
    ;;
esac
