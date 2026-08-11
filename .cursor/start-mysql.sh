#!/usr/bin/env bash
# Start mysqld (if not already running), wait for readiness, then bootstrap and
# seed the demo database. Safe to run on every boot: initialization, bootstrap,
# and seeding are all idempotent. Runs during `start` and returns once ready.
#
# The socket, pid file, and error log live under a user-writable runtime dir so
# nothing depends on the root-owned /var/run (a fresh tmpfs on every boot).
set -euo pipefail

DATADIR="${MYSQL_DATADIR:-/var/lib/mysql}"
RUNDIR="${MYSQL_RUNDIR:-/tmp/mysqld}"
SOCKET="${RUNDIR}/mysqld.sock"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"

mkdir -p "${RUNDIR}"

# Ensure the data directory exists (in case install did not run in this VM).
if [ ! -d "${DATADIR}/mysql" ]; then
  "${SCRIPT_DIR}/init-mysql.sh"
fi

if mysqladmin --socket="${SOCKET}" ping >/dev/null 2>&1; then
  echo "MySQL is already running."
else
  echo "Starting mysqld..."
  mysqld \
    --user="$(id -un)" \
    --datadir="${DATADIR}" \
    --socket="${SOCKET}" \
    --mysqlx-socket="${RUNDIR}/mysqlx.sock" \
    --pid-file="${RUNDIR}/mysqld.pid" \
    --log-error="${RUNDIR}/error.log" \
    >"${RUNDIR}/mysqld.out" 2>&1 &

  echo -n "Waiting for MySQL to accept connections"
  for _ in $(seq 1 60); do
    if mysqladmin --socket="${SOCKET}" ping >/dev/null 2>&1; then
      echo " ready."
      break
    fi
    echo -n "."
    sleep 1
  done

  if ! mysqladmin --socket="${SOCKET}" ping >/dev/null 2>&1; then
    echo " timed out. Last log lines:" >&2
    tail -n 40 "${RUNDIR}/error.log" "${RUNDIR}/mysqld.out" >&2 || true
    exit 1
  fi
fi

# Bootstrap the demo database and a dedicated TCP user (idempotent). The root
# account created by --initialize-insecure has an empty password and is reached
# over the local socket.
echo "Bootstrapping database and application user..."
mysql --socket="${SOCKET}" -u root <<'SQL'
CREATE DATABASE IF NOT EXISTS mcp_demo;
CREATE USER IF NOT EXISTS 'mcp'@'%' IDENTIFIED BY 'mcp';
CREATE USER IF NOT EXISTS 'mcp'@'localhost' IDENTIFIED BY 'mcp';
GRANT ALL PRIVILEGES ON mcp_demo.* TO 'mcp'@'%';
GRANT ALL PRIVILEGES ON mcp_demo.* TO 'mcp'@'localhost';
FLUSH PRIVILEGES;
SQL

echo "Seeding demo database..."
cd "${REPO_DIR}"
if [ -d node_modules ]; then
  npm run seed
else
  echo "node_modules not found; skipping seed (run 'npm ci' first)."
fi

if [ ! -f "${REPO_DIR}/config/config.yaml" ]; then
  cp "${REPO_DIR}/config/config.example.yaml" "${REPO_DIR}/config/config.yaml"
  echo "Created config/config.yaml from example."
fi

echo "MySQL is ready on 127.0.0.1:3306 (user: mcp, password: mcp, db: mcp_demo)."
