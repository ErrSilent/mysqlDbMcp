#!/usr/bin/env bash
# Idempotently initialize the MySQL data directory as the current user.
# Runs during `install`; produces durable files captured by the snapshot.
set -euo pipefail

DATADIR="${MYSQL_DATADIR:-/var/lib/mysql}"
RUNDIR="${MYSQL_RUNDIR:-/tmp/mysqld}"

mkdir -p "${RUNDIR}"

if [ -d "${DATADIR}/mysql" ]; then
  echo "MySQL data directory already initialized at ${DATADIR}."
  exit 0
fi

echo "Initializing MySQL data directory at ${DATADIR} (insecure root, no password)..."
# Override socket/pid/log paths so initialization never depends on the
# root-owned /var/run or /var/log directories.
mysqld --initialize-insecure \
  --user="$(id -un)" \
  --datadir="${DATADIR}" \
  --log-error="${RUNDIR}/init.log"
echo "MySQL data directory initialized."
