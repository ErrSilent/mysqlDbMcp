import mysql from "mysql2/promise";
import type { DbConfig } from "./config.js";

const READ_ONLY_STATEMENT = /^\s*(select|show|describe|desc|explain|with)\b/i;

// Reject statements that stack multiple queries or attempt to mutate data.
const FORBIDDEN_TOKENS =
  /\b(insert|update|delete|drop|alter|create|truncate|replace|grant|revoke|call|set|lock|rename)\b/i;

export class Database {
  private pool: mysql.Pool;

  constructor(config: DbConfig) {
    this.pool = mysql.createPool({
      host: config.host,
      port: config.port,
      user: config.user,
      password: config.password,
      database: config.database,
      connectionLimit: config.connectionLimit,
      waitForConnections: true,
      multipleStatements: false,
    });
  }

  async ping(): Promise<void> {
    const conn = await this.pool.getConnection();
    try {
      await conn.ping();
    } finally {
      conn.release();
    }
  }

  async listTables(): Promise<string[]> {
    const [rows] = await this.pool.query<mysql.RowDataPacket[]>("SHOW TABLES");
    return rows.map((row) => Object.values(row)[0] as string);
  }

  async describeTable(table: string): Promise<mysql.RowDataPacket[]> {
    if (!/^[A-Za-z0-9_]+$/.test(table)) {
      throw new Error(`Invalid table name: ${table}`);
    }
    const [rows] = await this.pool.query<mysql.RowDataPacket[]>(
      `DESCRIBE \`${table}\``,
    );
    return rows;
  }

  assertReadOnly(sql: string): void {
    const trimmed = sql.trim().replace(/;\s*$/, "");
    if (trimmed.includes(";")) {
      throw new Error("Multiple statements are not allowed.");
    }
    if (!READ_ONLY_STATEMENT.test(trimmed)) {
      throw new Error(
        "Only read-only statements (SELECT/SHOW/DESCRIBE/EXPLAIN/WITH) are allowed.",
      );
    }
    if (FORBIDDEN_TOKENS.test(trimmed)) {
      throw new Error("Statement contains a forbidden data-modifying keyword.");
    }
  }

  async runQuery(
    sql: string,
    limit: number,
  ): Promise<{ rows: mysql.RowDataPacket[]; truncated: boolean }> {
    this.assertReadOnly(sql);
    const [rows] = await this.pool.query<mysql.RowDataPacket[]>(sql);
    const truncated = rows.length > limit;
    return { rows: truncated ? rows.slice(0, limit) : rows, truncated };
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}
