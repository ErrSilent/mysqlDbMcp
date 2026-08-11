import type { Pool, ResultSetHeader, RowDataPacket } from "mysql2/promise";
import type { DatasourceConfig } from "../config/schema.js";
import type { SecurityGuard } from "../security/guard.js";
import { AppError } from "../errors.js";
import { executeResult, queryRows, withSession } from "./session.js";

export interface QueryResult {
  rows: RowDataPacket[];
  row_count: number;
  truncated: boolean;
  max_rows: number;
}

export interface ExplainResult {
  format: "traditional" | "json";
  plan: unknown;
}

export class QueryService {
  constructor(
    private readonly pool: Pool,
    private readonly ds: DatasourceConfig,
    private readonly guard: SecurityGuard,
  ) {}

  private session<T>(fn: Parameters<typeof withSession<T>>[2]): Promise<T> {
    return withSession(
      this.pool,
      {
        timeoutMs: this.guard.queryTimeoutMs,
        setMaxExecutionTime: this.ds.mysql_version_hint !== "5.7",
      },
      fn,
    );
  }

  async runReadOnly(
    sql: string,
    params: unknown[] | undefined,
    limit?: number,
  ): Promise<QueryResult> {
    const { sql: safeSql, kind } = this.guard.assertSqlAllowed(this.ds, sql);
    if (kind === "write") {
      throw new AppError(
        "WRITE_DISABLED",
        "run_query only executes read-only statements; use run_write when enabled",
      );
    }
    const maxRows = Math.min(limit ?? this.guard.maxRows, this.guard.maxRows);

    return this.session(async (conn) => {
      try {
        const rows = await queryRows(conn, safeSql, params);
        const truncated = rows.length > maxRows;
        return {
          rows: truncated ? rows.slice(0, maxRows) : rows,
          row_count: Math.min(rows.length, maxRows),
          truncated,
          max_rows: maxRows,
        };
      } catch (error) {
        if (error instanceof AppError) throw error;
        throw new AppError("QUERY_ERROR", (error as Error).message);
      }
    });
  }

  async explain(
    sql: string,
    params: unknown[] | undefined,
    formatJson: boolean,
  ): Promise<ExplainResult> {
    const { sql: safeSql } = this.guard.assertSqlAllowed(this.ds, sql);
    // Wrap as EXPLAIN — re-validate the explain statement itself.
    const explainSql = formatJson
      ? `EXPLAIN FORMAT=JSON ${safeSql}`
      : `EXPLAIN ${safeSql}`;
    this.guard.assertSqlAllowed(this.ds, explainSql);

    return this.session(async (conn) => {
      try {
        if (formatJson) {
          try {
            const rows = await queryRows(conn, explainSql, params);
            const raw = rows[0]?.EXPLAIN ?? rows[0]?.["EXPLAIN"];
            let plan: unknown = rows;
            if (typeof raw === "string") {
              try {
                plan = JSON.parse(raw);
              } catch {
                plan = raw;
              }
            } else if (raw !== undefined) {
              plan = raw;
            }
            return { format: "json" as const, plan };
          } catch {
            // Fallback for MySQL 5.7 without FORMAT=JSON support edge cases.
            const rows = await queryRows(conn, `EXPLAIN ${safeSql}`, params);
            return { format: "traditional" as const, plan: rows };
          }
        }
        const rows = await queryRows(conn, explainSql, params);
        return { format: "traditional" as const, plan: rows };
      } catch (error) {
        if (error instanceof AppError) throw error;
        throw new AppError("QUERY_ERROR", (error as Error).message);
      }
    });
  }

  async runWrite(
    sql: string,
    params: unknown[] | undefined,
  ): Promise<{ affected_rows: number; insert_id: number; warning_status: number }> {
    if (!this.guard.isWriteAllowedFor(this.ds)) {
      throw new AppError(
        "WRITE_DISABLED",
        "Write operations are disabled for this datasource",
      );
    }
    const { sql: safeSql, kind } = this.guard.assertSqlAllowed(this.ds, sql);
    if (kind !== "write") {
      throw new AppError(
        "SQL_FORBIDDEN",
        "run_write only accepts INSERT/UPDATE/DELETE/REPLACE",
      );
    }

    return this.session(async (conn) => {
      try {
        const result: ResultSetHeader = await executeResult(
          conn,
          safeSql,
          params,
        );
        return {
          affected_rows: result.affectedRows,
          insert_id: Number(result.insertId),
          warning_status: result.warningStatus,
        };
      } catch (error) {
        if (error instanceof AppError) throw error;
        throw new AppError("QUERY_ERROR", (error as Error).message);
      }
    });
  }
}
