import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { Database } from "./db.js";

export function buildServer(db: Database): McpServer {
  const server = new McpServer({
    name: "mysqldbmcp",
    version: "0.1.0",
  });

  server.registerTool(
    "list_tables",
    {
      title: "List tables",
      description: "List all tables in the configured MySQL database.",
      inputSchema: {},
    },
    async () => {
      const tables = await db.listTables();
      const text =
        tables.length === 0
          ? "No tables found in the database."
          : tables.map((t) => `- ${t}`).join("\n");
      return { content: [{ type: "text", text }] };
    },
  );

  server.registerTool(
    "describe_table",
    {
      title: "Describe table",
      description: "Return the column schema for a single table.",
      inputSchema: {
        table: z.string().min(1).describe("Name of the table to describe."),
      },
    },
    async ({ table }) => {
      const columns = await db.describeTable(table);
      return {
        content: [{ type: "text", text: JSON.stringify(columns, null, 2) }],
      };
    },
  );

  server.registerTool(
    "run_query",
    {
      title: "Run read-only query",
      description:
        "Execute a single read-only SQL statement (SELECT/SHOW/DESCRIBE/EXPLAIN/WITH) and return the rows as JSON.",
      inputSchema: {
        sql: z.string().min(1).describe("A single read-only SQL statement."),
        limit: z
          .number()
          .int()
          .positive()
          .max(1000)
          .default(100)
          .describe("Maximum number of rows to return."),
      },
    },
    async ({ sql, limit }) => {
      try {
        const { rows, truncated } = await db.runQuery(sql, limit);
        const header = truncated
          ? `Returned first ${limit} row(s) (result truncated):`
          : `Returned ${rows.length} row(s):`;
        return {
          content: [
            { type: "text", text: `${header}\n${JSON.stringify(rows, null, 2)}` },
          ],
        };
      } catch (error) {
        return {
          isError: true,
          content: [
            {
              type: "text",
              text: `Query failed: ${(error as Error).message}`,
            },
          ],
        };
      }
    },
  );

  return server;
}
