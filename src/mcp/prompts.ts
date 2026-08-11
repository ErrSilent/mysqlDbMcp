import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

export function registerPrompts(server: McpServer): void {
  server.registerPrompt(
    "analyze_schema",
    {
      title: "Analyze schema",
      description: "Guide the model to inspect database/table metadata safely.",
      argsSchema: {
        datasource: z.string().optional().describe("Datasource name"),
        database: z.string().optional().describe("Database name"),
        table: z.string().optional().describe("Optional focus table"),
      },
    },
    async ({ datasource, database, table }) => ({
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: [
              "You are assisting with MySQL schema analysis via mysqldbmcp.",
              "Use only read-only tools (list_*/describe_table/list_indexes/list_primary_keys/list_foreign_keys).",
              "Do not attempt DML/DDL.",
              datasource ? `Datasource: ${datasource}` : "Use the default datasource.",
              database ? `Database: ${database}` : "Discover databases first if needed.",
              table
                ? `Focus on table: ${table} — fetch columns, indexes, PKs, FKs and summarize relationships.`
                : "List tables, then summarize notable structures and relationships.",
            ].join("\n"),
          },
        },
      ],
    }),
  );

  server.registerPrompt(
    "optimize_query",
    {
      title: "Optimize query",
      description: "Guide EXPLAIN-based query optimization.",
      argsSchema: {
        sql: z.string().describe("Read-only SQL to optimize"),
        datasource: z.string().optional(),
      },
    },
    async ({ sql, datasource }) => ({
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: [
              "Optimize the following read-only MySQL SQL using mysqldbmcp.",
              "1) Call explain_query with format_json=true.",
              "2) Inspect relevant indexes via list_indexes/describe_table.",
              "3) Propose rewritten SQL and indexing suggestions. Do not run writes.",
              datasource ? `Datasource: ${datasource}` : "",
              "SQL:",
              sql,
            ]
              .filter(Boolean)
              .join("\n"),
          },
        },
      ],
    }),
  );

  server.registerPrompt(
    "draft_readonly_sql",
    {
      title: "Draft read-only SQL",
      description: "Help draft a safe SELECT with parameters.",
      argsSchema: {
        intent: z.string().describe("What the user wants to query"),
        datasource: z.string().optional(),
        database: z.string().optional(),
      },
    },
    async ({ intent, datasource, database }) => ({
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: [
              "Draft a parameterized read-only SQL statement for mysqldbmcp run_query.",
              "Prefer `?` placeholders and never use multi-statements or DML/DDL.",
              "Inspect schema with metadata tools before drafting if table structure is unclear.",
              datasource ? `Datasource: ${datasource}` : "",
              database ? `Database: ${database}` : "",
              `Intent: ${intent}`,
            ]
              .filter(Boolean)
              .join("\n"),
          },
        },
      ],
    }),
  );
}
