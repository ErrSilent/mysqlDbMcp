#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

CONFIG="${MYSQLDBMCP_CONFIG:-$ROOT/config/config.yaml}"
if [[ ! -f "$CONFIG" ]]; then
  echo "Missing $CONFIG — copying from config.example.yaml"
  mkdir -p "$(dirname "$CONFIG")"
  cp "$ROOT/config/config.example.yaml" "$CONFIG"
fi

if [[ ! -f "$ROOT/dist/index.js" ]]; then
  npm run build
fi

exec node "$ROOT/dist/index.js" --mode stdio --config "$CONFIG"
