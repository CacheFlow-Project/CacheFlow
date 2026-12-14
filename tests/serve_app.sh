#!/usr/bin/env bash
# Construiește și pornește aplicația pentru testele E2E, legată de Supabase LOCAL (.env.test).
# Variabilele NEXT_PUBLIC_* se fixează la build, deci build-ul se face cu .env.test.
# Variabilele din proces au prioritate față de .env.local, care nu se citește aici.
set -euo pipefail
cd "$(dirname "$0")/.."

if [[ ! -f .env.test ]]; then
  echo "Lipsește .env.test. Pornește Supabase local (npm run db:test:start) și vezi TESTING.md." >&2
  exit 1
fi
set -a
# shellcheck disable=SC1091
. ./.env.test
set +a
case "${NEXT_PUBLIC_SUPABASE_URL:-}" in
  http://127.0.0.1*|http://localhost*) ;;
  *) echo "NEXT_PUBLIC_SUPABASE_URL din .env.test nu e local. Opresc." >&2; exit 1 ;;
esac

PORT="${E2E_PORT:-3100}"
node_modules/.bin/next build
exec node_modules/.bin/next start -p "$PORT"
