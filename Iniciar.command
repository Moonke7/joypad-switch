#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
PROJECT_DIR="$PWD"
mkdir -p .runtime .cache/npm .cache/expo
if ! command -v node >/dev/null 2>&1; then
  for node_candidate in "$HOME"/.nvm/versions/node/*/bin/node; do
    if [ -x "$node_candidate" ]; then export PATH="$(dirname "$node_candidate"):$PATH"; fi
  done
fi
if ! command -v node >/dev/null 2>&1; then echo 'Falta Node.js en el Mac.'; exit 1; fi
export npm_config_cache="$PROJECT_DIR/.cache/npm"
export EXPO_NO_TELEMETRY=1
export EXPO_NO_DEV_MENU=1
export CI=1
export REACT_NATIVE_PACKAGER_HOSTNAME="$(node -e 'const a=Object.values(require("os").networkInterfaces()).flat().filter(x=>x&&x.family==="IPv4"&&!x.internal&&!x.address.startsWith("100."));process.stdout.write((a.find(x=>x.address.startsWith("192.168."))||a[0]||{}).address||"")')"
export EXPO_PUBLIC_CONTROLLER_PORT=3003
export PORT=3003 TARGET_APP=Astris DSU_OFF=1
export GAME_APP_DIR=/Applications/Astris.app
ASTRIS_PREFS="$HOME/Library/Containers/V380-Ori.Astris/Data/Library/Preferences/V380-Ori.Astris.plist"
export GAME_INPUT_FILE="$ASTRIS_PREFS"
# This native client uses local HTTP/WS; no phone CA installation required.
unset TLS_KEY_FILE TLS_CERT_FILE TLS_CA_FILE
if [ ! -d "$GAME_APP_DIR" ]; then echo 'No encuentro /Applications/Astris.app'; exit 1; fi
if [ ! -f "$ASTRIS_PREFS" ]; then echo 'Abre Astris una vez y ciérralo antes de iniciar.'; exit 1; fi
if /usr/bin/pgrep -f '/Applications/Astris.app/Contents/MacOS/Astris' >/dev/null; then
  /usr/bin/python3 scripts/configure-astris.py "$ASTRIS_PREFS" --check
else
  if [ ! -f .runtime/Astris.before-controls.plist ]; then cp -p "$ASTRIS_PREFS" .runtime/Astris.before-controls.plist; fi
  cp -p "$ASTRIS_PREFS" ".runtime/Astris.before-controls-$(date +%Y%m%d-%H%M%S).plist"
  /usr/bin/python3 scripts/configure-astris.py "$ASTRIS_PREFS"
fi
if [ ! -d node_modules ]; then npm ci --no-audit --no-fund; fi
if [ ! -d app/node_modules ]; then (cd app && npm ci --no-audit --no-fund); fi
SERVER_OWNED=0
if /usr/bin/curl -fsS --max-time 1 http://127.0.0.1:3003/status >.runtime/status.json 2>/dev/null; then
  node -e 'const s=require(process.argv[1]);if(s.app!=="joypad-air"||s.targetApp!=="Astris"||s.port!==3003||s.maxPlayers!==4){console.error("Hay un servidor antiguo en 3003. Detén su Terminal con Ctrl+C y vuelve a abrir Iniciar.command.");process.exit(1)}' "$PROJECT_DIR/.runtime/status.json"
else
  nohup node server/index.js >.runtime/server.log 2>&1 </dev/null &
    SERVER_PID=$!
  echo "$SERVER_PID" >.runtime/server.pid
  SERVER_OWNED=1
fi
cleanup() {
  if [ "$SERVER_OWNED" = 1 ]; then kill "$SERVER_PID" 2>/dev/null || true; rm -f .runtime/server.pid; fi
}
trap cleanup EXIT
READY=0
for attempt in {1..30}; do
  if /usr/bin/curl -fsS --max-time 1 http://127.0.0.1:3003/status >.runtime/status.json 2>/dev/null; then READY=1; break; fi
  if [ "$SERVER_OWNED" = 1 ] && ! kill -0 "$SERVER_PID" 2>/dev/null; then break; fi
  sleep 1
done
if [ "$READY" != 1 ]; then cat .runtime/server.log; echo 'No pude abrir el servidor en el puerto 3003.'; exit 1; fi
echo 'Abre Expo Go en cada celular, escanea el QR y elige juego, jugador y mando.'
echo 'Solo en Kart: agitar usa objeto; pantalla plana mantiene derrape (opcionales).'
echo 'El joystick ocupa la mitad izquierda. Su centro es el punto donde apoyas el dedo.'
echo 'El QR desactiva el menú de desarrollo para que agitar use el objeto.'
if ! /usr/bin/pgrep -f '/Applications/Astris.app/Contents/MacOS/Astris' >/dev/null; then
  /usr/bin/open "$GAME_APP_DIR" || echo 'Abre Astris desde Aplicaciones para cargar el juego.'
fi
node scripts/expo-qr.mjs
cd app
exec_notice='Deja esta Terminal abierta mientras juegas. Ctrl+C detiene Expo y el servidor.'
echo "$exec_notice"
node node_modules/expo/bin/cli start --lan --port 8081 --max-workers 2 --clear "$@"
