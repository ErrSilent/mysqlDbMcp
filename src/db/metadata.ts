import type { Pool, RowDataPacket } from "mysql2/promise";
import type { SecurityGuard } from "../security/guard.js";
import type { DatasourceConfig } from "../config/schema.js";
import { AppError } from "../errors.js";
import { queryRows, withSession } from "./session.js";

function qId(name: string): string {
  return `\`${name.replace(/`/g, "``")}\``;
}

export class MetadataService {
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

  async listDatabases(): Promise<string[]> {
    return this.session(async (conn) => {
      const rows = await queryRows(
        conn,
        `SELECT SCHEMA_NAME AS name
         FROM INFORMATION_SCHEMA.SCHEMATA
         ORDER BY SCHEMA_NAME`,
      );
      const names = rows.map((r) => String(r.name));
      return names.filter((db) => {
        try {
          this.guard.assertDatabaseAllowed(this.ds, db);
          return true;
        } catch {
          return false;
        }
      });
    });
  }

  async listTables(database?: string): Promise<string[]> {
    const db = database ?? this.ds.database;
    this.guard.assertDatabaseAllowed(this.ds, db);
    return this.session(async (conn) => {
      const rows = await queryRows(
        conn,
        `SELECT TABLE_NAME AS name
         FROM INFORMATION_SCHEMA.TABLES
         WHERE TABLE_SCHEMA = ?
           AND TABLE_TYPE = 'BASE TABLE'
         ORDER BY TABLE_NAME`,
        [db],
      );
      return rows
        .map((r) => String(r.name))
        .filter((table) => {
          try {
            this.guard.assertTableAllowed(this.ds, db, table);
            return true;
          } catch {
            return false;
          }
        });
    });
  }

  async describeTable(
    table: string,
    database?: string,
  ): Promise<RowDataPacket[]> {
    const db = database ?? this.ds.database;
    this.guard.assertTableAllowed(this.ds, db, table);
    return this.session(async (conn) => {
      return queryRows(
        conn,
        `SELECT
           COLUMN_NAME AS column_name,
           COLUMN_TYPE AS column_type,
           IS_NULLABLE AS is_nullable,
           COLUMN_KEY AS column_key,
           COLUMN_DEFAULT AS column_default,
           EXTRA AS extra,
           COLUMN_COMMENT AS column_comment,
           CHARACTER_SET_NAME AS character_set,
           COLLATION_NAME AS collation
         FROM INFORMATION_SCHEMA.COLUMNS
         WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ?
         ORDER BY ORDINAL_POSITION`,
        [db, table],
      );
    });
  }

  async listIndexes(
    table: string,
    database?: string,
  ): Promise<RowDataPacket[]> {
    const db = database ?? this.ds.database;
    this.guard.assertTableAllowed(this.ds, db, table);
    return this.session(async (conn) => {
      return queryRows(
        conn,
        `SELECT
           INDEX_NAME AS index_name,
           NON_UNIQUE AS non_unique,
           SEQ_IN_INDEX AS seq_in_index,
           COLUMN_NAME AS column_name,
           COLLATION AS collation,
           CARDINALITY AS cardinality,
           INDEX_TYPE AS index_type,
           NULLABLE AS nullable
         FROM INFORMATION_SCHEMA.STATISTICS
         WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ?
         ORDER BY INDEX_NAME, SEQ_IN_INDEX`,
        [db, table],
      );
    });
  }

  async listPrimaryKeys(
    table: string,
    database?: string,
  ): Promise<RowDataPacket[]> {
    const db = database ?? this.ds.database;
    this.guard.assertTableAllowed(this.ds, db, table);
    return this.session(async (conn) => {
      return queryRows(
        conn,
        `SELECT
           kcu.COLUMN_NAME AS column_name,
           kcu.ORDINAL_POSITION AS ordinal_position
         FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS tc
         JOIN INFORMATION_SCHEMA.KEY_COLUMN_USAGE kcu
           ON tc.CONSTRAINT_NAME = kcu.CONSTRAINT_NAME
          AND tc.TABLE_SCHEMA = kcu.TABLE_SCHEMA
          AND tc.TABLE_NAME = kcu.TABLE_NAME
         WHERE tc.TABLE_SCHEMA = ?
           AND tc.TABLE_NAME = ?
           AND tc.CONSTRAINT_TYPE = 'PRIMARY KEY'
         ORDER BY kcu.ORDINAL_POSITION`,
        [db, table],
      );
    });
  }

  async listForeignKeys(
    table: string,
    database?: string,
  ): Promise<RowDataPacket[]> {
    const db = database ?? this.ds.database;
    this.guard.assertTableAllowed(this.ds, db, table);
    return this.session(async (conn) => {
      return queryRows(
        conn,
        `SELECT
           kcu.CONSTRAINT_NAME AS constraint_name,
           kcu.COLUMN_NAME AS column_name,
           kcu.ORDINAL_POSITION AS ordinal_position,
           kcu.REFERENCED_TABLE_SCHEMA AS referenced_table_schema,
           kcu.REFERENCED_TABLE_NAME AS referenced_table_name,
           kcu.REFERENCED_COLUMN_NAME AS referenced_column_name,
           rc.UPDATE_RULE AS update_rule,
           rc.DELETE_RULE AS delete_rule
         FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE kcu
         JOIN INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS rc
           ON kcu.CONSTRAINT_NAME = rc.CONSTRAINT_NAME
          AND kcu.CONSTRAINT_SCHEMA = rc.CONSTRAINT_SCHEMA
         WHERE kcu.TABLE_SCHEMA = ?
           AND kcu.TABLE_NAME = ?
           AND kcu.REFERENCED_TABLE_NAME IS NOT NULL
         ORDER BY kcu.CONSTRAINT_NAME, kcu.ORDINAL_POSITION`,
        [db, table],
      );
    });
  }

  async getTableSchemaBundle(
    table: string,
    database?: string,
  ): Promise<Record<string, unknown>> {
    const db = database ?? this.ds.database;
    const [columns, indexes, primaryKeys, foreignKeys] = await Promise.all([
      this.describeTable(table, db),
      this.listIndexes(table, db),
      this.listPrimaryKeys(table, db),
      this.listForeignKeys(table, db),
    ]);
    return {
      datasource: this.ds.name,
      database: db,
      table,
      columns,
      indexes,
      primary_keys: primaryKeys,
      foreign_keys: foreignKeys,
    };
  }
}

export function assertSafeQualified(
  database: string,
  table: string,
): string {
  if (!/^[A-Za-z0-9_]+$/.test(database) || !/^[A-Za-z0-9_]+$/.test(table)) {
    throw new AppError("SECURITY_DENIED", "Invalid qualified table name");
  }
  return `${qId(database)}.${qId(table)}`;
}
