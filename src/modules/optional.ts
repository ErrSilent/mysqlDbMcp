import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { DbFacade } from "../db/facade.js";
import { AppError, toolErrorResult, toolOkResult } from "../errors.js";
import { queryRows, withSession } from "../db/session.js";
import { datasourceArg } from "../mcp/tools/common.js";

export function registerOptionalModules(server: McpServer, db: DbFacade): void {
  const mods = db.config.modules;

  if (mods.slow_sql.enabled) {
    server.registerTool(
      "analyze_slow_sql",
      {
        title: "Analyze slow SQL",
        description:
          "Optional: summarize recent statements from performance_schema (requires privileges).",
        inputSchema: {
          datasource: datasourceArg,
          limit: z.number().int().positive().max(100).default(20),
        },
      },
      async ({ datasource, limit }) => {
        try {
          const result = await db.audit.wrap(
            "analyze_slow_sql",
            { datasource, limit },
            async () => {
              const pool = db.pools.getPool(datasource);
              const ds = db.pools.getConfig(datasource);
              return withSession(
                pool,
                { timeoutMs: db.guard.queryTimeoutMs },
                async (conn) => {
                  try {
                    const rows = await queryRows(
                      conn,
                      `SELECT
                         DIGEST_TEXT AS digest_text,
                         COUNT_STAR AS exec_count,
                         ROUND(AVG_TIMER_WAIT / 1e12, 6) AS avg_seconds,
                         ROUND(MAX_TIMER_WAIT / 1e12, 6) AS max_seconds,
                         ROUND(SUM_TIMER_WAIT / 1e12, 6) AS sum_seconds
                       FROM performance_schema.events_statements_summary_by_digest
                       WHERE DIGEST_TEXT IS NOT NULL
                       ORDER BY SUM_TIMER_WAIT DESC
                       LIMIT ?`,
                      [limit],
                    );
                    return {
                      datasource: ds.name,
                      source: "performance_schema.events_statements_summary_by_digest",
                      rows,
                    };
                  } catch (error) {
                    throw new AppError(
                      "NOT_SUPPORTED",
                      `Slow SQL analysis unavailable: ${(error as Error).message}`,
                    );
                  }
                },
              );
            },
          );
          return toolOkResult(result);
        } catch (error) {
          return toolErrorResult(error);
        }
      },
    );
  }

  if (mods.health_check.enabled) {
    server.registerTool(
      "health_check",
      {
        title: "Database health check",
        description: "Optional: ping datasource and collect basic status variables.",
        inputSchema: { datasource: datasourceArg },
      },
      async ({ datasource }) => {
        try {
          const result = await db.audit.wrap(
            "health_check",
            { datasource },
            async () => {
              const pool = db.pools.getPool(datasource);
              const ds = db.pools.getConfig(datasource);
              return withSession(
                pool,
                { timeoutMs: db.guard.queryTimeoutMs },
                async (conn) => {
                  await conn.ping();
                  const versionRows = await queryRows(conn, "SELECT VERSION() AS version");
                  const statusRows = await queryRows(
                    conn,
                    `SHOW GLOBAL STATUS WHERE Variable_name IN
                      ('Threads_connected','Threads_running','Uptime','Questions','Slow_queries')`,
                  );
                  const varRows = await queryRows(
                    conn,
                    `SHOW GLOBAL VARIABLES WHERE Variable_name IN
                      ('version','max_connections','read_only','super_read_only')`,
                  );
                  return {
                    datasource: ds.name,
                    ok: true,
                    version: versionRows[0]?.version,
                    status: Object.fromEntries(
                      statusRows.map((r) => [r.Variable_name, r.Value]),
                    ),
                    variables: Object.fromEntries(
                      varRows.map((r) => [r.Variable_name, r.Value]),
                    ),
                  };
                },
              );
            },
          );
          return toolOkResult(result);
        } catch (error) {
          return toolErrorResult(error);
        }
      },
    );
  }

  if (mods.test_data.enabled) {
    server.registerTool(
      "generate_test_data",
      {
        title: "Generate test data",
        description:
          "Optional: insert simple synthetic rows. Requires write capability explicitly enabled.",
        inputSchema: {
          datasource: datasourceArg,
          table: z.string().min(1),
          database: z.string().optional(),
          rows: z.number().int().positive().max(100).default(5),
        },
      },
      async ({ datasource, table, database, rows }) => {
        try {
          const result = await db.audit.wrap(
            "generate_test_data",
            { datasource, table, database, rows },
            async () => {
              const ds = db.pools.getConfig(datasource);
              if (!db.guard.isWriteAllowedFor(ds)) {
                throw new AppError(
                  "WRITE_DISABLED",
                  "generate_test_data requires write mode (readonly=false, allow_write=true, force_readonly=false)",
                );
              }
              const dbName = database ?? ds.database;
              db.guard.assertTableAllowed(ds, dbName, table);
              const columns = await db.metadata(datasource).describeTable(table, dbName);
              const insertable = columns.filter(
                (c) =>
                  !String(c.extra ?? "")
                    .toLowerCase()
                    .includes("auto_increment"),
              );
              if (insertable.length === 0) {
                throw new AppError(
                  "NOT_SUPPORTED",
                  "No insertable columns found for test data generation",
                );
              }
              const colNames = insertable.map((c) => String(c.column_name));
              const placeholders = colNames.map(() => "?").join(", ");
              const colList = colNames.map((c) => `\`${c}\``).join(", ");
              let affected = 0;
              for (let i = 0; i < rows; i++) {
                const values = insertable.map((c) =>
                  syntheticValue(String(c.column_type), i),
                );
                const sql = `INSERT INTO \`${dbName}\`.\`${table}\` (${colList}) VALUES (${placeholders})`;
                const writeResult = await db.query(datasource).runWrite(sql, values);
                affected += writeResult.affected_rows;
              }
              return { table, database: dbName, inserted: affected };
            },
          );
          return toolOkResult(result);
        } catch (error) {
          return toolErrorResult(error);
        }
      },
    );
  }

  if (mods.vector_search.enabled) {
    server.registerTool(
      "vector_search",
      {
        title: "MySQL vector search",
        description:
          "Optional: attempt vector / distance query. Returns NOT_SUPPORTED when the server lacks vector features.",
        inputSchema: {
          datasource: datasourceArg,
          sql: z
            .string()
            .min(1)
            .describe("Read-only SQL using vector functions/distance if available"),
          params: z
            .array(z.union([z.string(), z.number(), z.boolean(), z.null()]))
            .optional(),
          limit: z.number().int().positive().optional(),
        },
      },
      async ({ datasource, sql, params, limit }) => {
        try {
          const result = await db.audit.wrap(
            "vector_search",
            { datasource, sql, params, limit },
            async () => {
              const pool = db.pools.getPool(datasource);
              const probed = await withSession(
                pool,
                { timeoutMs: db.guard.queryTimeoutMs },
                async (conn) => {
                  try {
                    const rows = await queryRows(
                      conn,
                      `SELECT COUNT(*) AS cnt
                       FROM INFORMATION_SCHEMA.ROUTINES
                       WHERE ROUTINE_SCHEMA = 'sys'
                          OR ROUTINE_NAME LIKE '%distance%'
                          OR ROUTINE_NAME LIKE '%vector%'`,
                    );
                    return Number(rows[0]?.cnt ?? 0);
                  } catch {
                    return 0;
                  }
                },
              );
              // Still try the user SQL as read-only; surface clear error if functions missing.
              try {
                return await db.query(datasource).runReadOnly(sql, params, limit);
              } catch (error) {
                throw new AppError(
                  "NOT_SUPPORTED",
                  `Vector search failed (probe_hits=${probed}): ${(error as Error).message}`,
                );
              }
            },
          );
          return toolOkResult(result);
        } catch (error) {
          return toolErrorResult(error);
        }
      },
    );
  }
}

function syntheticValue(columnType: string, index: number): string | number | null {
  const t = columnType.toLowerCase();
  if (t.includes("int") || t.includes("decimal") || t.includes("float") || t.includes("double")) {
    return index + 1;
  }
  if (t.includes("date") || t.includes("time")) {
    return new Date(Date.UTC(2024, 0, 1 + (index % 28))).toISOString().slice(0, 19).replace("T", " ");
  }
  if (t.includes("json")) {
    return JSON.stringify({ seed: index, source: "mysqldbmcp" });
  }
  return `mcp_test_${index}`;
}
