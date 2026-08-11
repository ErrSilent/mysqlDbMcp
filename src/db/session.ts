import type { Pool, PoolConnection, RowDataPacket, ResultSetHeader } from "mysql2/promise";
import { AppError } from "../errors.js";

export interface SessionOptions {
  timeoutMs: number;
  /** MySQL 8.0+ supports max_execution_time in milliseconds for SELECT. */
  setMaxExecutionTime?: boolean;
}

/**
 * Borrow a dedicated connection for one request (session isolation).
 * Applies timeout via Promise.race and optional max_execution_time.
 */
export async function withSession<T>(
  pool: Pool,
  options: SessionOptions,
  fn: (conn: PoolConnection) => Promise<T>,
): Promise<T> {
  const conn = await pool.getConnection();
  let timedOut = false;
  let timer: NodeJS.Timeout | undefined;

  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      timedOut = true;
      reject(
        new AppError("QUERY_TIMEOUT", `Query exceeded timeout of ${options.timeoutMs}ms`, {
          timeout_ms: options.timeoutMs,
        }),
      );
    }, options.timeoutMs);
  });

  try {
    if (options.setMaxExecutionTime) {
      try {
        // Best-effort; ignored/fails on 5.7.
        await conn.query(`SET SESSION max_execution_time = ${Math.max(1, options.timeoutMs)}`);
      } catch {
        // ignore
      }
    }

    const result = await Promise.race([fn(conn), timeoutPromise]);
    return result;
  } finally {
    if (timer) clearTimeout(timer);
    try {
      if (timedOut) {
        // Destroy to cancel in-flight query when possible.
        conn.destroy();
      } else {
        conn.release();
      }
    } catch {
      // ignore release errors
    }
  }
}

type SqlParam = string | number | boolean | Date | null | Buffer;

export async function queryRows(
  conn: PoolConnection,
  sql: string,
  params?: unknown[],
): Promise<RowDataPacket[]> {
  if (params && params.length > 0) {
    const [rows] = await conn.execute<RowDataPacket[]>(
      sql,
      params as SqlParam[],
    );
    return rows;
  }
  const [rows] = await conn.query<RowDataPacket[]>(sql);
  return rows;
}

export async function executeResult(
  conn: PoolConnection,
  sql: string,
  params?: unknown[],
): Promise<ResultSetHeader> {
  const [result] = await conn.execute<ResultSetHeader>(
    sql,
    (params ?? []) as SqlParam[],
  );
  return result;
}
