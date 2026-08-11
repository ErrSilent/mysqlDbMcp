#!/usr/bin/env bash
# Start mysqld (if not already running), wait for readiness, then seed the
# demo database. Safe to run on every boot: initialization and seeding are
# both idempotent. Runs during `start` and must return once MySQL is ready.
set -euo pipefail

DATADIR="/var/lib/mysql"
SOCKET="/var/run/mysqld/mysqld.sock"
REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

mkdir -p /var/run/mysqld

# Ensure the data directory exists (in case install did not run in this VM).
if [ ! -d "${DATADIR}/mysql" ]; then
  "$(dirname "${BASH_SOURCE[0]}")/init-mysql.sh"
fi

if mysqladmin --socket="${SOCKET}" ping >/dev/null 2>&1; then
  echo "MySQL is already running."
else
  echo "Starting mysqld..."
  mysqld --user="$(id -un)" --datadir="${DATADIR}" --socket="${SOCKET}" \
    >/tmp/mysqld.log 2>&1 &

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
    tail -n 40 /tmp/mysqld.log >&2 || true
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

echo "MySQL is ready on 127.0.0.1:3306 (user: mcp, password: mcp, db: mcp_demo)."
