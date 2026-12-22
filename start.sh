#!/bin/sh
set -eu
cd "$(dirname "$0")"
if ! command -v node >/dev/null || ! command -v npm >/dev/null; then
  echo "Instala Node.js 24 con npm y vuelve a ejecutar este archivo." >&2
  exit 1
fi
if ! node -e "for (const name of ['express','ws','qrcode','qrcode-terminal']) require.resolve(name)" 2>/dev/null; then
  npm ci --omit=optional
fi
if [ "${1:-}" = "--check" ]; then
  exec npm run test:eden
fi
exec npm run eden
