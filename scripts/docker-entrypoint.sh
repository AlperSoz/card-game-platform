#!/bin/sh
set -eu

DB_PATH="${TALO_DB_PATH:-/tmp/talo.sqlite}"
DB_DIR="$(dirname "$DB_PATH")"
mkdir -p "$DB_DIR"

if [ -n "${LITESTREAM_BUCKET:-}" ] && [ -n "${LITESTREAM_ENDPOINT:-}" ] && command -v litestream >/dev/null 2>&1; then
  echo "[talo] Litestream enabled (bucket: $LITESTREAM_BUCKET, endpoint: $LITESTREAM_ENDPOINT) — restoring from replica if present..."
  litestream restore -if-replica-exists -config /app/litestream.yml "$DB_PATH"
  echo "[talo] Starting server under Litestream replication..."
  exec litestream replicate -config /app/litestream.yml -exec "node apps/server/dist/index.js"
fi

echo "[talo] Starting server without Litestream replication (DB: $DB_PATH)..."
exec node apps/server/dist/index.js
