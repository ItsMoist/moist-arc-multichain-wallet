#!/usr/bin/env bash
# Serve the wallet on this machine behind TLS.
# Usage:
#   DOMAIN=wallet.example.com SUPABASE_DOMAIN=supabase.wallet.example.com ./scripts/serve-self-host.sh
#   DOMAIN=localhost SUPABASE_DOMAIN=localhost:8444 ./scripts/serve-self-host.sh

set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

DOMAIN="${DOMAIN:-localhost}"
SUPABASE_DOMAIN="${SUPABASE_DOMAIN:-supabase.localhost}"
export APP_DOMAIN="$DOMAIN"
export SUPABASE_DOMAIN
export APP_URL="${APP_URL:-https://$DOMAIN}"
export SUPABASE_URL="${SUPABASE_URL:-http://127.0.0.1:54321}"

if ! command -v caddy >/dev/null 2>&1; then
  echo "Caddy is required for TLS. Install it from https://caddyserver.com/docs/install" >&2
  exit 1
fi

if [[ ! -f .env.local ]]; then
  echo "Missing .env.local. Copy .env.example and fill in Supabase and Circle values." >&2
  exit 1
fi

if ! grep -q '^NEXT_PUBLIC_SUPABASE_URL=https://' .env.local; then
  echo "Set NEXT_PUBLIC_SUPABASE_URL to the HTTPS Supabase URL before serving behind TLS." >&2
  echo "Example: NEXT_PUBLIC_SUPABASE_URL=https://${SUPABASE_DOMAIN}" >&2
  exit 1
fi

npm run build

npx next start --hostname 127.0.0.1 --port 3000 &
APP_PID=$!

cleanup() {
  kill "$APP_PID" >/dev/null 2>&1 || true
}
trap cleanup EXIT

for _ in $(seq 1 30); do
  if curl -sf "http://127.0.0.1:3000" >/dev/null; then
    break
  fi
  sleep 1
done

echo "Wallet is behind TLS at ${APP_URL}"
echo "Supabase is proxied at https://${SUPABASE_DOMAIN}"
caddy run --config "$ROOT/deploy/Caddyfile" --adapter caddyfile
