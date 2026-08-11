import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { DbFacade } from "../db/facade.js";
import { registerCoreTools } from "./tools/core.js";
import { registerResources } from "./resources.js";
import { registerPrompts } from "./prompts.js";
import { registerOptionalModules } from "../modules/optional.js";

export function buildMcpServer(db: DbFacade): McpServer {
  const server = new McpServer({
    name: "mysqldbmcp",
    version: "1.0.0",
  });

  registerCoreTools(server, db);
  registerResources(server, db);
  registerPrompts(server);
  registerOptionalModules(server, db);

  return server;
}
