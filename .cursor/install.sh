#!/usr/bin/env bash
# Idempotent repository bootstrap: install dependencies, build the server, and
# initialize the MySQL data directory. Must terminate and start no long-running
# process.
set -euo pipefail

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "${REPO_DIR}"

echo "== Installing npm dependencies =="
npm ci

echo "== Building TypeScript =="
npm run build

echo "== Initializing MySQL data directory =="
"${REPO_DIR}/.cursor/init-mysql.sh"

echo "Install complete."
