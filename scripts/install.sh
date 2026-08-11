#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

if [[ ! -f package-lock.json ]]; then
  npm install
else
  npm ci
fi
npm run build
echo "Install complete. Next: copy config/config.example.yaml to config/config.yaml and start."
