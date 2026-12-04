import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

const replyInChinese =
  "请用中文回答。工具名保持英文（例如 list_tables、describe_table、run_query），不要发明中文工具名。";

export function registerPrompts(server: McpServer): void {
  server.registerPrompt(
    "analyze_schema",
    {
      title: "分析表结构",
      description: "引导模型用只读工具安全查看库表元数据，并用中文总结。",
      argsSchema: {
        datasource: z.string().optional().describe("数据源名称"),
        database: z.string().optional().describe("数据库名称"),
        table: z.string().optional().describe("可选，重点分析的表"),
      },
    },
    async ({ datasource, database, table }) => ({
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: [
              "你正在通过 mysqldbmcp 协助分析 MySQL 表结构。",
              replyInChinese,
              "只使用只读工具（list_*、describe_table、list_indexes、list_primary_keys、list_foreign_keys）。",
              "不要尝试 DML 或 DDL。",
              datasource ? `数据源：${datasource}` : "使用默认数据源。",
              database ? `数据库：${database}` : "如有需要，先发现有哪些数据库。",
              table
                ? `重点分析表：${table}。请取出字段、索引、主键、外键，并用中文概括表之间的关系。`
                : "先列出表，再用中文概括值得注意的结构和关系。",
            ].join("\n"),
          },
        },
      ],
    }),
  );

  server.registerPrompt(
    "optimize_query",
    {
      title: "优化查询",
      description: "引导模型基于 EXPLAIN 优化查询，并用中文给出建议。",
      argsSchema: {
        sql: z.string().describe("要优化的只读 SQL"),
        datasource: z.string().optional().describe("数据源名称"),
      },
    },
    async ({ sql, datasource }) => ({
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: [
              "请用 mysqldbmcp 优化下面这条只读 MySQL SQL。",
              replyInChinese,
              "1) 调用 explain_query，并将 format_json 设为 true。",
              "2) 用 list_indexes 和 describe_table 查看相关索引与字段。",
              "3) 用中文给出改写后的 SQL 和索引建议。不要执行写入。",
              datasource ? `数据源：${datasource}` : "",
              "SQL：",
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
      title: "起草只读 SQL",
      description: "帮助起草带参数的安全 SELECT，并用中文说明。",
      argsSchema: {
        intent: z.string().describe("用户想查询的内容"),
        datasource: z.string().optional().describe("数据源名称"),
        database: z.string().optional().describe("数据库名称"),
      },
    },
    async ({ intent, datasource, database }) => ({
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: [
              "请为 mysqldbmcp 的 run_query 起草一条参数化只读 SQL。",
              replyInChinese,
              "优先使用 `?` 占位符，禁止多语句以及 DML/DDL。",
              "表结构不清楚时，先用元数据工具查看再起草。",
              datasource ? `数据源：${datasource}` : "",
              database ? `数据库：${database}` : "",
              `查询意图：${intent}`,
            ]
              .filter(Boolean)
              .join("\n"),
          },
        },
      ],
    }),
  );
}
