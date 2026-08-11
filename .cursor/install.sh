#!/usr/bin/env bash
# Cursor Cloud Agent install — terminate; no long-running processes.
set -euo pipefail
cd "$(dirname "$0")/.."
npm ci
npm run build
# Ensure a working config exists for e2e / local runs inside the agent.
if [[ ! -f config/config.yaml ]]; then
  cp config/config.example.yaml config/config.yaml
fi
