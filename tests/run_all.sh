#!/usr/bin/env bash
# Rulează TOATE testele automate CacheFlow, de la zero, pe Supabase LOCAL (Docker):
#   1. unit (node:test)
#   2. Supabase local: pornire, toate migrațiile de la zero, importul conținutului
#   3. aplicația construită și pornită pe :3100
#   4. integrare (pytest + API Supabase)
#   5. E2E (Playwright): desktop Chromium, Pixel 7, iPhone 13 (WebKit)
# Rapoartele ajung în test-results/. Aplicația pornită aici se oprește la final, chiar și la eroare.
#
# Variabile opționale:
#   SKIP_WEBKIT=1   sare peste iPhone 13 / WebKit
#   E2E_PORT=3100   portul aplicației de test
set -uo pipefail
cd "$(dirname "$0")/.."
ROOT="$PWD"
RESULTS="$ROOT/test-results"
PORT="${E2E_PORT:-3100}"
APP_PID=""
FAILED=()

step() { printf '\n\033[1m=== %s ===\033[0m\n' "$1"; }
fail() { echo "EROARE: $1" >&2; exit 1; }

cleanup() {
  if [[ -n "$APP_PID" ]] && kill -0 "$APP_PID" 2>/dev/null; then
    echo "Opresc aplicația de test (pid $APP_PID)."
    # Aplicația rulează în propriul grup de procese (setsid): oprim tot grupul, cu next-server cu tot.
    kill -- "-$APP_PID" 2>/dev/null || kill "$APP_PID" 2>/dev/null
    wait "$APP_PID" 2>/dev/null
  fi
}
trap cleanup EXIT

# ---- Node 24 (AGENTS.md: proiectul folosește Node 24) ----
if [[ "$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null)" != "24" ]] && [[ -s "$HOME/.nvm/nvm.sh" ]]; then
  set +u # nvm folosește variabile nedefinite
  unset npm_config_prefix # pus de `npm run`; nvm refuză să ruleze cu el
  # shellcheck disable=SC1091
  . "$HOME/.nvm/nvm.sh" >/dev/null
  nvm use 24 >/dev/null || fail "Node 24 nu e instalat în nvm (nvm install 24)."
  set -u
fi
[[ "$(node -p 'process.versions.node.split(".")[0]')" == "24" ]] || fail "E nevoie de Node 24, ai $(node -v)."

rm -rf "$RESULTS"
mkdir -p "$RESULTS"

# ---- 1. Unit ----
step "1/5 Teste unitare"
npm test 2>&1 | tee "$RESULTS/unit.txt" || FAILED+=("unit")

# ---- Mediul Python ----
PY="$ROOT/tests/.venv/bin/python"
if [[ ! -x "$PY" ]]; then
  step "Pregătesc mediul Python (tests/.venv)"
  python3 -m venv tests/.venv || fail "Nu pot crea tests/.venv (e nevoie de Python 3)."
  "$PY" -m pip install --quiet -r tests/requirements.txt || fail "pip install a eșuat."
fi
"$PY" -m playwright install chromium webkit >/dev/null 2>&1 || true

# ---- 2. Supabase local ----
step "2/5 Supabase local: pornire, migrații de la zero, conținut"
command -v docker >/dev/null || fail "Docker nu e instalat sau nu rulează."
if ! npx supabase status >/dev/null 2>&1; then
  npm run --silent db:test:start || fail "Supabase local nu a pornit."
fi
# Cheile locale diferă de la un calculator la altul, deci .env.test se regenerează mereu.
STATUS_ENV="$(npx supabase status -o env 2>/dev/null)" || fail "Nu pot citi datele Supabase local."
get() { printf '%s\n' "$STATUS_ENV" | sed -n "s/^$1=\"\{0,1\}\([^\"]*\)\"\{0,1\}$/\1/p"; }
API_URL="$(get API_URL)"
case "$API_URL" in
  http://127.0.0.1*|http://localhost*) ;;
  *) fail "Supabase nu pare local ($API_URL). Opresc." ;;
esac
umask 077
cat > .env.test <<EOF
# Generat de tests/run_all.sh din \`npx supabase status -o env\` pentru Supabase LOCAL (teste). Nu e producția.
NEXT_PUBLIC_SUPABASE_URL=$API_URL
NEXT_PUBLIC_SUPABASE_ANON_KEY=$(get ANON_KEY)
SUPABASE_SERVICE_ROLE_KEY=$(get SERVICE_ROLE_KEY)
E2E_BASE_URL=http://localhost:$PORT
EOF
umask 022
npm run --silent db:test:reset || fail "Migrațiile nu rulează de la zero (supabase db reset)."
npm run --silent db:test:seed || fail "Importul conținutului (backend/seed.mjs) a eșuat."

# ---- 3. Aplicația ----
step "3/5 Construiesc și pornesc aplicația pe :$PORT"
if curl -s -o /dev/null "http://localhost:$PORT/start"; then
  fail "Portul $PORT e deja ocupat. Oprește ce rulează acolo sau alege alt port cu E2E_PORT."
fi
E2E_PORT="$PORT" setsid bash tests/serve_app.sh > "$RESULTS/app.log" 2>&1 &
APP_PID=$!
for _ in $(seq 1 300); do
  curl -s -o /dev/null "http://localhost:$PORT/start" && break
  kill -0 "$APP_PID" 2>/dev/null || { tail -30 "$RESULTS/app.log"; fail "Aplicația nu a pornit (vezi test-results/app.log)."; }
  sleep 1
done
curl -s -o /dev/null "http://localhost:$PORT/start" || fail "Aplicația nu răspunde după 5 minute."

# ---- 4. Integrare ----
step "4/5 Teste de integrare"
(cd tests && "$PY" -m pytest integration --junitxml="$RESULTS/integration.xml") || FAILED+=("integrare")

# ---- 5. E2E ----
E2E_ARGS=(--screenshot only-on-failure --tracing retain-on-failure)

step "5/5 E2E: desktop (Chromium, 1440 px și 375 px)"
(cd tests && "$PY" -m pytest e2e --browser chromium "${E2E_ARGS[@]}" \
  --output "$RESULTS/e2e-desktop" --junitxml="$RESULTS/e2e-desktop.xml") || FAILED+=("e2e desktop")

step "5/5 E2E: Pixel 7 (Chromium)"
(cd tests && "$PY" -m pytest e2e -m mobile --browser chromium --device "Pixel 7" "${E2E_ARGS[@]}" \
  --output "$RESULTS/e2e-pixel7" --junitxml="$RESULTS/e2e-pixel7.xml") || FAILED+=("e2e Pixel 7")

step "5/5 E2E: iPhone 13 (WebKit)"
if [[ "${SKIP_WEBKIT:-0}" == "1" ]]; then
  echo "Sărit: SKIP_WEBKIT=1."
elif ! "$PY" -c "from playwright.sync_api import sync_playwright as p
with p() as pw: pw.webkit.launch().close()" >/dev/null 2>&1; then
  echo "Sărit: WebKit nu pornește pe acest calculator (lipsesc biblioteci de sistem:"
  echo "        sudo tests/.venv/bin/python -m playwright install-deps webkit). În CI rulează."
else
  (cd tests && "$PY" -m pytest e2e -m mobile --browser webkit --device "iPhone 13" "${E2E_ARGS[@]}" \
    --output "$RESULTS/e2e-iphone13" --junitxml="$RESULTS/e2e-iphone13.xml") || FAILED+=("e2e iPhone 13")
fi

# ---- Rezumat ----
step "Rezumat"
echo "Rapoarte: test-results/ (JUnit XML; capturi și trace doar la testele picate)"
if ((${#FAILED[@]})); then
  echo "AU PICAT: ${FAILED[*]}"
  exit 1
fi
echo "Toate testele au trecut."
