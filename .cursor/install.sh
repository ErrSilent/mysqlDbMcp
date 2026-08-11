#!/usr/bin/env bash
# Idempotent repository bootstrap: install dependencies and build the server.
# Must terminate and start no long-running process.
#
# NOTE: The MySQL data directory is intentionally NOT initialized here. With
# environment builds, `install` output is baked into the snapshot, and a live
# InnoDB data directory captured that way cannot be reopened on a fresh pod
# (overlayfs copy-up yields InnoDB "OS error 22/122"). The data directory is
# therefore initialized fresh on every boot by `.cursor/start-mysql.sh`.
set -euo pipefail

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "${REPO_DIR}"

echo "== Installing npm dependencies =="
npm ci

echo "== Building TypeScript =="
npm run build

echo "Install complete."
