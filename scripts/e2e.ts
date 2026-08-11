import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

type TextContent = { type: string; text?: string };

function renderContent(result: unknown): string {
  const content = (result as { content?: TextContent[] }).content ?? [];
  return content
    .filter((c) => c.type === "text")
    .map((c) => c.text ?? "")
    .join("\n");
}

function cleanEnv(): Record<string, string> {
  const env: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (value !== undefined) env[key] = value;
  }
  return env;
}

async function main(): Promise<void> {
  const transport = new StdioClientTransport({
    command: process.env.MCP_SERVER_COMMAND ?? "node",
    args: (process.env.MCP_SERVER_ARGS ?? "dist/index.js").split(" "),
    env: cleanEnv(),
    stderr: "inherit",
  });

  const client = new Client({ name: "mysqldbmcp-e2e", version: "0.1.0" });
  await client.connect(transport);
  console.log("Connected to MCP server.\n");

  const { tools } = await client.listTools();
  console.log("Available tools:");
  for (const tool of tools) {
    console.log(`  - ${tool.name}: ${tool.description ?? ""}`);
  }
  console.log();

  console.log("[list_tables]");
  const listResult = await client.callTool({ name: "list_tables", arguments: {} });
  console.log(renderContent(listResult), "\n");

  console.log("[describe_table] customers");
  const describeResult = await client.callTool({
    name: "describe_table",
    arguments: { table: "customers" },
  });
  console.log(renderContent(describeResult), "\n");

  console.log("[run_query] join customers + orders");
  const queryResult = await client.callTool({
    name: "run_query",
    arguments: {
      sql:
        "SELECT c.name, COUNT(o.id) AS orders, COALESCE(SUM(o.total), 0) AS spent " +
        "FROM customers c LEFT JOIN orders o ON o.customer_id = c.id " +
        "GROUP BY c.id ORDER BY spent DESC",
    },
  });
  const queryText = renderContent(queryResult);
  console.log(queryText, "\n");

  console.log("[run_query] rejects a write (expected failure)");
  const writeResult = await client.callTool({
    name: "run_query",
    arguments: { sql: "DELETE FROM customers" },
  });
  const writeText = renderContent(writeResult);
  console.log(writeText, "\n");

  await client.close();

  const failures: string[] = [];
  if (!queryText.includes("Ada Lovelace")) {
    failures.push("run_query did not return expected seeded data.");
  }
  if (!/forbidden|read-only/i.test(writeText)) {
    failures.push("run_query did not reject a write statement.");
  }
  if (tools.length !== 3) {
    failures.push(`expected 3 tools, got ${tools.length}.`);
  }

  if (failures.length > 0) {
    console.error("E2E FAILED:\n" + failures.map((f) => `  - ${f}`).join("\n"));
    process.exit(1);
  }
  console.log("E2E PASSED: all assertions succeeded.");
}

main().catch((error) => {
  console.error(`E2E error: ${(error as Error).message}`);
  process.exit(1);
});
