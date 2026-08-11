#!/usr/bin/env node
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { loadDbConfig } from "./config.js";
import { Database } from "./db.js";
import { buildServer } from "./server.js";

async function main(): Promise<void> {
  const config = loadDbConfig();
  const db = new Database(config);

  // Fail fast if the database is unreachable so the client sees a clear error.
  await db.ping();

  const server = buildServer(db);
  const transport = new StdioServerTransport();
  await server.connect(transport);

  // stderr is safe for logging; stdout is reserved for the MCP protocol.
  console.error(
    `mysqldbmcp connected to mysql://${config.user}@${config.host}:${config.port}/${config.database}`,
  );

  const shutdown = async () => {
    await db.close();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((error) => {
  console.error(`Fatal: ${(error as Error).message}`);
  process.exit(1);
});
