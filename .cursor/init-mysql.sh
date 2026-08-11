#!/usr/bin/env bash
# Idempotently initialize the MySQL data directory as the current user.
# Runs during `install`; produces durable files captured by the snapshot.
set -euo pipefail

DATADIR="/var/lib/mysql"

mkdir -p /var/run/mysqld

if [ -d "${DATADIR}/mysql" ]; then
  echo "MySQL data directory already initialized at ${DATADIR}."
  exit 0
fi

echo "Initializing MySQL data directory at ${DATADIR} (insecure root, no password)..."
mysqld --initialize-insecure --user="$(id -un)" --datadir="${DATADIR}"
echo "MySQL data directory initialized."
