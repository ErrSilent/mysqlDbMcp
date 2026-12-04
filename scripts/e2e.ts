import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { resolve } from "node:path";
import { existsSync, copyFileSync, mkdirSync } from "node:fs";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

async function callTool(
  client: Client,
  name: string,
  args: Record<string, unknown> = {},
) {
  const result = await client.callTool({ name, arguments: args });
  const text = (result.content as Array<{ type: string; text?: string }>)
    .map((c) => c.text ?? "")
    .join("\n");
  return { isError: Boolean(result.isError), text, raw: result };
}

async function main(): Promise<void> {
  const root = resolve(import.meta.dirname, "..");
  const configPath = resolve(root, "config/config.yaml");
  if (!existsSync(configPath)) {
    mkdirSync(resolve(root, "config"), { recursive: true });
    copyFileSync(resolve(root, "config/config.example.yaml"), configPath);
  }

  const transport = new StdioClientTransport({
    command: "node",
    args: [
      resolve(root, "dist/index.js"),
      "--mode",
      "stdio",
      "--config",
      configPath,
    ],
    cwd: root,
    stderr: "pipe",
  });

  const client = new Client({ name: "mysqldbmcp-e2e", version: "1.0.0" });
  await client.connect(transport);

  try {
    const tools = await client.listTools();
    const names = tools.tools.map((t) => t.name);
    console.log("tools:", names.join(", "));
    for (const required of [
      "list_datasources",
      "list_databases",
      "list_tables",
      "describe_table",
      "list_indexes",
      "list_primary_keys",
      "list_foreign_keys",
      "run_query",
      "explain_query",
    ]) {
      assert(names.includes(required), `missing tool: ${required}`);
    }
    assert(!names.includes("run_write"), "run_write must not be registered by default");
    const listDatasources = tools.tools.find((t) => t.name === "list_datasources");
    assert(
      listDatasources?.description?.includes("数据源"),
      "tool descriptions should be Chinese",
    );

    const ds = await callTool(client, "list_datasources");
    assert(!ds.isError, ds.text);
    assert(ds.text.includes("primary"), "expected primary datasource");

    const tables = await callTool(client, "list_tables", { datasource: "primary" });
    assert(!tables.isError, tables.text);
    assert(tables.text.includes("customers"), "expected customers table");

    const desc = await callTool(client, "describe_table", {
      datasource: "primary",
      table: "customers",
    });
    assert(!desc.isError, desc.text);
    assert(desc.text.includes("email"), "expected email column");

    const indexes = await callTool(client, "list_indexes", { table: "customers" });
    assert(!indexes.isError, indexes.text);

    const pks = await callTool(client, "list_primary_keys", { table: "customers" });
    assert(!pks.isError, pks.text);

    const fks = await callTool(client, "list_foreign_keys", { table: "orders" });
    assert(!fks.isError, fks.text);

    const query = await callTool(client, "run_query", {
      sql: `SELECT c.name, COUNT(o.id) AS orders, SUM(o.total) AS spent
            FROM customers c
            JOIN orders o ON o.customer_id = c.id
            GROUP BY c.name
            ORDER BY c.name`,
      limit: 50,
    });
    assert(!query.isError, query.text);
    assert(query.text.includes("Ada Lovelace"), "expected seeded customer");

    const explained = await callTool(client, "explain_query", {
      sql: "SELECT * FROM customers WHERE id = ?",
      params: [1],
      format_json: true,
    });
    assert(!explained.isError, explained.text);

    const denied = await callTool(client, "run_query", {
      sql: "DELETE FROM customers WHERE id = 1",
    });
    assert(denied.isError, "DELETE should be rejected");
    assert(
      denied.text.includes("WRITE_DISABLED") ||
        denied.text.includes("SQL_FORBIDDEN") ||
        denied.text.includes("forbidden"),
      `unexpected deny payload: ${denied.text}`,
    );

    const multi = await callTool(client, "run_query", {
      sql: "SELECT 1; SELECT 2",
    });
    assert(multi.isError, "multi-statement should be rejected");

    const whitelist = await callTool(client, "run_query", {
      datasource: "secondary",
      sql: "SELECT * FROM does_not_exist_table_xyz",
    });
    assert(whitelist.isError, "unknown table should fail whitelist or query");

    // Resources / prompts smoke
    const resources = await client.listResources();
    assert(
      resources.resources.some((r) => r.uri === "mysql://datasources"),
      "datasources resource missing",
    );

    const prompts = await client.listPrompts();
    assert(
      prompts.prompts.some((p) => p.name === "analyze_schema"),
      "analyze_schema prompt missing",
    );
    const analyze = await client.getPrompt({
      name: "analyze_schema",
      arguments: {},
    });
    const analyzeText = analyze.messages
      .map((message) =>
        message.content.type === "text" ? message.content.text : "",
      )
      .join("\n");
    assert(
      analyzeText.includes("请用中文回答"),
      "analyze_schema should instruct the model to reply in Chinese",
    );
    assert(
      analyze.messages.length > 0 &&
        prompts.prompts.find((p) => p.name === "analyze_schema")?.description?.includes(
          "中文",
        ),
      "analyze_schema description should be Chinese",
    );

    console.log("E2E PASSED: all assertions succeeded.");
  } finally {
    await client.close();
  }
}

main().catch((error) => {
  console.error(`E2E FAILED: ${(error as Error).message}`);
  process.exit(1);
});
