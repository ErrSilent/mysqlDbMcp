import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { DbFacade } from "../../db/facade.js";
import { toolErrorResult, toolOkResult } from "../../errors.js";
import {
  databaseArg,
  datasourceArg,
  limitArg,
  paramsArg,
  sqlArg,
  tableArg,
} from "./common.js";

export function registerCoreTools(server: McpServer, db: DbFacade): void {
  server.registerTool(
    "list_datasources",
    {
      title: "列出数据源",
      description: "列出已配置的 MySQL 数据源（名称、主机、端口、默认库）。",
      inputSchema: {},
    },
    async () => {
      try {
        const result = await db.audit.wrap("list_datasources", {}, async () =>
          db.pools.list(),
        );
        return toolOkResult(result);
      } catch (error) {
        return toolErrorResult(error);
      }
    },
  );

  server.registerTool(
    "list_databases",
    {
      title: "列出数据库",
      description: "列出某个数据源上可见的数据库，并按白名单过滤。",
      inputSchema: { datasource: datasourceArg },
    },
    async ({ datasource }) => {
      try {
        const result = await db.audit.wrap(
          "list_databases",
          { datasource },
          async () => db.metadata(datasource).listDatabases(),
        );
        return toolOkResult({ datasource: datasource ?? db.pools.defaultName, databases: result });
      } catch (error) {
        return toolErrorResult(error);
      }
    },
  );

  server.registerTool(
    "list_tables",
    {
      title: "列出表",
      description: "列出某个库中的基表，并按白名单过滤。",
      inputSchema: {
        datasource: datasourceArg,
        database: databaseArg,
      },
    },
    async ({ datasource, database }) => {
      try {
        const result = await db.audit.wrap(
          "list_tables",
          { datasource, database },
          async () => db.metadata(datasource).listTables(database),
        );
        return toolOkResult({
          datasource: datasource ?? db.pools.defaultName,
          database: database ?? db.pools.getConfig(datasource).database,
          tables: result,
        });
      } catch (error) {
        return toolErrorResult(error);
      }
    },
  );

  server.registerTool(
    "describe_table",
    {
      title: "查看表字段",
      description: "返回表的字段元数据（来自 INFORMATION_SCHEMA.COLUMNS）。",
      inputSchema: {
        datasource: datasourceArg,
        database: databaseArg,
        table: tableArg,
      },
    },
    async ({ datasource, database, table }) => {
      try {
        const result = await db.audit.wrap(
          "describe_table",
          { datasource, database, table },
          async () => db.metadata(datasource).describeTable(table, database),
        );
        return toolOkResult({
          datasource: datasource ?? db.pools.defaultName,
          database: database ?? db.pools.getConfig(datasource).database,
          table,
          columns: result,
        });
      } catch (error) {
        return toolErrorResult(error);
      }
    },
  );

  server.registerTool(
    "list_indexes",
    {
      title: "列出索引",
      description: "返回某张表的索引元数据。",
      inputSchema: {
        datasource: datasourceArg,
        database: databaseArg,
        table: tableArg,
      },
    },
    async ({ datasource, database, table }) => {
      try {
        const result = await db.audit.wrap(
          "list_indexes",
          { datasource, database, table },
          async () => db.metadata(datasource).listIndexes(table, database),
        );
        return toolOkResult({ table, indexes: result });
      } catch (error) {
        return toolErrorResult(error);
      }
    },
  );

  server.registerTool(
    "list_primary_keys",
    {
      title: "列出主键",
      description: "返回某张表的主键列。",
      inputSchema: {
        datasource: datasourceArg,
        database: databaseArg,
        table: tableArg,
      },
    },
    async ({ datasource, database, table }) => {
      try {
        const result = await db.audit.wrap(
          "list_primary_keys",
          { datasource, database, table },
          async () => db.metadata(datasource).listPrimaryKeys(table, database),
        );
        return toolOkResult({ table, primary_keys: result });
      } catch (error) {
        return toolErrorResult(error);
      }
    },
  );

  server.registerTool(
    "list_foreign_keys",
    {
      title: "列出外键",
      description: "返回某张表的外键约束。",
      inputSchema: {
        datasource: datasourceArg,
        database: databaseArg,
        table: tableArg,
      },
    },
    async ({ datasource, database, table }) => {
      try {
        const result = await db.audit.wrap(
          "list_foreign_keys",
          { datasource, database, table },
          async () => db.metadata(datasource).listForeignKeys(table, database),
        );
        return toolOkResult({ table, foreign_keys: result });
      } catch (error) {
        return toolErrorResult(error);
      }
    },
  );

  server.registerTool(
    "run_query",
    {
      title: "执行只读 SQL",
      description:
        "执行单条只读 SQL（SELECT/SHOW/DESCRIBE/EXPLAIN/WITH），可带绑定参数。默认拒绝 DML/DDL。",
      inputSchema: {
        datasource: datasourceArg,
        sql: sqlArg,
        params: paramsArg,
        limit: limitArg,
      },
    },
    async ({ datasource, sql, params, limit }) => {
      try {
        const result = await db.audit.wrap(
          "run_query",
          { datasource, sql, params, limit },
          async () => db.query(datasource).runReadOnly(sql, params, limit),
        );
        return toolOkResult(result);
      } catch (error) {
        return toolErrorResult(error);
      }
    },
  );

  server.registerTool(
    "explain_query",
    {
      title: "查看执行计划",
      description:
        "对只读语句执行 EXPLAIN。MySQL 8.0 可选用 FORMAT=JSON。",
      inputSchema: {
        datasource: datasourceArg,
        sql: sqlArg,
        params: paramsArg,
        format_json: z
          .boolean()
          .default(true)
          .describe("支持时优先使用 EXPLAIN FORMAT=JSON。"),
      },
    },
    async ({ datasource, sql, params, format_json }) => {
      try {
        const result = await db.audit.wrap(
          "explain_query",
          { datasource, sql, params, format_json },
          async () => db.query(datasource).explain(sql, params, format_json),
        );
        return toolOkResult(result);
      } catch (error) {
        return toolErrorResult(error);
      }
    },
  );

  // Write tool only when globally enabled (still per-datasource force_readonly applies).
  if (db.guard.allowWriteGlobally) {
    server.registerTool(
      "run_write",
      {
        title: "执行写入 SQL（需显式开启）",
        description:
          "执行 INSERT/UPDATE/DELETE/REPLACE。需要 security.readonly=false、security.allow_write=true，且 datasource.force_readonly=false。DDL 仍然拦截。",
        inputSchema: {
          datasource: datasourceArg,
          sql: sqlArg,
          params: paramsArg,
        },
      },
      async ({ datasource, sql, params }) => {
        try {
          const result = await db.audit.wrap(
            "run_write",
            { datasource, sql, params },
            async () => db.query(datasource).runWrite(sql, params),
          );
          return toolOkResult(result);
        } catch (error) {
          return toolErrorResult(error);
        }
      },
    );
  }
}
