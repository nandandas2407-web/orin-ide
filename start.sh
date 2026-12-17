#!/usr/bin/env bash
# OrinIDE fast launcher — starts in well under a second.
#   ./start.sh            local only        ./start.sh --lan      share on your Wi-Fi
#   ./start.sh -p 8080    custom port       ./start.sh --install  force dependency install
#   ./start.sh --open     open the browser
set -e
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT"

PORT="${PORT:-3000}"; OPEN=0; FORCE=0
while [ $# -gt 0 ]; do
  case "$1" in
    --lan)     export ORIN_ALLOW_LAN=1 ;;
    -p|--port) PORT="$2"; shift ;;
    --open)    OPEN=1 ;;
    --install) FORCE=1 ;;
    -h|--help) sed -n '2,6p' "$0"; exit 0 ;;
  esac; shift
done
export PORT

command -v node >/dev/null 2>&1 || { echo "✖ Node.js 20.19+ is required (Termux: pkg install nodejs)"; exit 1; }

# Install ONLY if a dependency folder is missing.
if [ "$FORCE" = 1 ] || ! node -e "const fs=require('fs');process.exit(Object.keys(require('./package.json').dependencies).every(d=>fs.existsSync('node_modules/'+d+'/package.json'))?0:1)"; then
  echo "◆ Installing dependencies (first run only)…"
  npm install --omit=dev --no-audit --no-fund --prefer-offline --loglevel=error
fi

mkdir -p "$HOME/orin-ide-projects"

if [ "$OPEN" = 1 ]; then
  ( sleep 0.6
    URL="http://127.0.0.1:$PORT"
    command -v xdg-open >/dev/null && xdg-open "$URL" >/dev/null 2>&1 \
      || command -v open >/dev/null && open "$URL" \
      || command -v termux-open-url >/dev/null && termux-open-url "$URL" ) &
fi

exec node backend/server.js
