# mysqlDbMcp

A [Model Context Protocol](https://modelcontextprotocol.io) (MCP) server that exposes
**read-only** access to a MySQL database over stdio. It is written in TypeScript
using the official `@modelcontextprotocol/sdk` and `mysql2`.

## Tools

| Tool | Description |
| --- | --- |
| `list_tables` | List all tables in the configured database. |
| `describe_table` | Return the column schema for a single table. |
| `run_query` | Run a single read-only statement (`SELECT`/`SHOW`/`DESCRIBE`/`EXPLAIN`/`WITH`) and return rows as JSON. |

`run_query` refuses multiple statements and any data-modifying keyword
(`INSERT`, `UPDATE`, `DELETE`, `DROP`, ...), so the server cannot mutate data.

## Configuration

The server is configured entirely through environment variables:

| Variable | Default | Description |
| --- | --- | --- |
| `MYSQL_HOST` | `127.0.0.1` | MySQL host. |
| `MYSQL_PORT` | `3306` | MySQL port. |
| `MYSQL_USER` | `mcp` | MySQL user. |
| `MYSQL_PASSWORD` | `mcp` | MySQL password. |
| `MYSQL_DATABASE` | `mcp_demo` | Database to expose. |
| `MYSQL_CONNECTION_LIMIT` | `5` | Connection pool size. |

## Development

```bash
npm ci          # install dependencies
npm run build   # compile TypeScript to dist/
npm run seed    # create/seed the demo tables (requires a running MySQL)
npm run e2e     # spawn the server and exercise every tool end to end
npm start       # run the compiled server over stdio
```

### Using it from an MCP client

Point any MCP client at the compiled entrypoint:

```json
{
  "mcpServers": {
    "mysql": {
      "command": "node",
      "args": ["dist/index.js"],
      "env": { "MYSQL_DATABASE": "mcp_demo" }
    }
  }
}
```

## Cloud Agent environment

`.cursor/environment.json` provisions everything needed to develop this server in
a Cursor Cloud Agent:

- **Base image** (`.cursor/Dockerfile`): Ubuntu 24.04 with MySQL 8.0 and Node.js 22.
- **`install`** (`.cursor/install.sh`): `npm ci` and build.
- **`start`** (`.cursor/start-mysql.sh`): initializes a fresh MySQL data directory,
  starts `mysqld`, bootstraps the `mcp_demo` database and `mcp` user, and seeds
  sample data (all idempotent). The data dir is created at boot rather than during
  `install` so no live InnoDB files are baked into an environment build snapshot.
- **`terminals`**: tails the MySQL error log (`/tmp/mysqld/error.log`).
