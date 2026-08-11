#!/usr/bin/env node
import {
  loadConfig,
  parseCliArgs,
  printHelp,
  resolveMode,
} from "./config/loader.js";
import { DbFacade } from "./db/facade.js";
import { toStructuredError } from "./errors.js";
import { buildMcpServer } from "./mcp/server.js";
import { startHttp } from "./transport/http.js";
import { startStdio } from "./transport/stdio.js";

async function main(): Promise<void> {
  const args = parseCliArgs();
  if (args.help) {
    printHelp();
    process.exit(0);
  }

  const config = loadConfig(args.configPath);
  const mode = resolveMode(args.mode, config);
  const db = new DbFacade(config);

  console.error(
    `mysqldbmcp starting mode=${mode} config=${args.configPath} datasources=${config.datasources.map((d) => d.name).join(",")}`,
  );

  await db.pools.pingAll();

  const shutdownHooks: Array<() => Promise<void>> = [() => db.close()];

  const shutdown = async (signal: string) => {
    console.error(`mysqldbmcp shutting down (${signal})`);
    for (const hook of shutdownHooks.splice(0)) {
      try {
        await hook();
      } catch (error) {
        console.error("Shutdown error:", error);
      }
    }
    process.exit(0);
  };
  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));

  if (mode === "stdio") {
    const server = buildMcpServer(db);
    await startStdio(server);
    return;
  }

  const http = await startHttp(() => buildMcpServer(db), config);
  shutdownHooks.unshift(() => http.close());
}

main().catch((error) => {
  const structured = toStructuredError(error);
  console.error(`Fatal: ${JSON.stringify(structured)}`);
  process.exit(1);
});
