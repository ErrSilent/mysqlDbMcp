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
      title: "List datasources",
      description: "List configured MySQL datasources (name, host, port, database).",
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
      title: "List databases",
      description: "List databases visible on a datasource, filtered by whitelist.",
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
      title: "List tables",
      description: "List base tables in a database, filtered by whitelist.",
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
      title: "Describe table columns",
      description: "Return column metadata for a table (INFORMATION_SCHEMA.COLUMNS).",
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
      title: "List indexes",
      description: "Return index metadata for a table.",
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
      title: "List primary keys",
      description: "Return primary key columns for a table.",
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
      title: "List foreign keys",
      description: "Return foreign key constraints for a table.",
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
      title: "Run read-only SQL",
      description:
        "Execute a single read-only SQL statement (SELECT/SHOW/DESCRIBE/EXPLAIN/WITH) with optional bound parameters. DML/DDL is rejected by default.",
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
      title: "Explain SQL plan",
      description:
        "Run EXPLAIN (optionally FORMAT=JSON on MySQL 8.0) for a read-only statement.",
      inputSchema: {
        datasource: datasourceArg,
        sql: sqlArg,
        params: paramsArg,
        format_json: z
          .boolean()
          .default(true)
          .describe("Prefer EXPLAIN FORMAT=JSON when supported."),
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
        title: "Run write SQL (explicitly enabled)",
        description:
          "Execute INSERT/UPDATE/DELETE/REPLACE. Requires security.readonly=false, security.allow_write=true, and datasource.force_readonly=false. DDL remains blocked.",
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
