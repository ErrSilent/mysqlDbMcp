import type { AppConfig, DatasourceConfig, SecurityConfig } from "../config/schema.js";
import { AppError } from "../errors.js";
import {
  classifySql,
  containsForbiddenKeyword,
  extractTableNames,
  hasMultipleStatements,
  isIdentifierSafe,
  normalizeSql,
  type SqlKind,
} from "./sql-policy.js";

export class SecurityGuard {
  constructor(
    private readonly security: SecurityConfig,
    private readonly datasources: Map<string, DatasourceConfig>,
  ) {}

  static fromConfig(config: AppConfig): SecurityGuard {
    const map = new Map(config.datasources.map((d) => [d.name, d]));
    return new SecurityGuard(config.security, map);
  }

  get maxRows(): number {
    return this.security.max_rows;
  }

  get queryTimeoutMs(): number {
    return this.security.query_timeout_ms;
  }

  /** Global write gate: both flags required. */
  get allowWriteGlobally(): boolean {
    return this.security.allow_write === true && this.security.readonly === false;
  }

  getDatasource(name?: string): DatasourceConfig {
    const key = name ?? [...this.datasources.keys()][0];
    if (!key) {
      throw new AppError("DATASOURCE_NOT_FOUND", "No datasources configured");
    }
    const ds = this.datasources.get(key);
    if (!ds) {
      throw new AppError(
        "DATASOURCE_NOT_FOUND",
        `Datasource not found: ${key}`,
        { available: [...this.datasources.keys()] },
      );
    }
    return ds;
  }

  isWriteAllowedFor(ds: DatasourceConfig): boolean {
    return this.allowWriteGlobally && ds.force_readonly === false;
  }

  assertIdentifier(kind: "database" | "table", value: string): void {
    if (!isIdentifierSafe(value)) {
      throw new AppError(
        "SECURITY_DENIED",
        `Invalid ${kind} identifier: ${value}`,
      );
    }
  }

  assertDatabaseAllowed(ds: DatasourceConfig, database: string): void {
    this.assertIdentifier("database", database);
    const list = ds.whitelist.databases;
    if (list.includes("*")) return;
    if (!list.includes(database)) {
      throw new AppError(
        "WHITELIST_DENIED",
        `Database "${database}" is not in whitelist for datasource "${ds.name}"`,
        { whitelist: list },
      );
    }
  }

  assertTableAllowed(
    ds: DatasourceConfig,
    database: string,
    table: string,
  ): void {
    this.assertDatabaseAllowed(ds, database);
    this.assertIdentifier("table", table);
    const list = ds.whitelist.tables;
    if (list.includes("*")) return;
    if (!list.includes(table)) {
      throw new AppError(
        "WHITELIST_DENIED",
        `Table "${table}" is not in whitelist for datasource "${ds.name}"`,
        { whitelist: list },
      );
    }
  }

  /**
   * Validate SQL against security policy.
   * Returns normalized SQL and classification.
   */
  assertSqlAllowed(
    ds: DatasourceConfig,
    sql: string,
  ): { sql: string; kind: SqlKind } {
    const normalized = normalizeSql(sql);
    if (!normalized) {
      throw new AppError("SQL_FORBIDDEN", "SQL must not be empty");
    }
    if (hasMultipleStatements(normalized)) {
      throw new AppError(
        "SQL_FORBIDDEN",
        "Multiple statements are not allowed",
      );
    }

    const kind = classifySql(normalized);
    const writeOk = this.isWriteAllowedFor(ds);

    if (kind === "unknown") {
      throw new AppError(
        "SQL_FORBIDDEN",
        "Only SELECT/SHOW/DESCRIBE/EXPLAIN/WITH (and explicitly enabled writes) are allowed",
      );
    }

    if (kind === "write") {
      if (!writeOk) {
        throw new AppError(
          "WRITE_DISABLED",
          "Write operations are disabled. Set security.readonly=false, security.allow_write=true, and datasource.force_readonly=false.",
        );
      }
      // When writes are enabled, still block DDL/admin keywords from deny list
      // that are not simple DML.
      const ddlHit = containsForbiddenKeyword(normalized, [
        "DROP",
        "ALTER",
        "TRUNCATE",
        "CREATE",
        "GRANT",
        "REVOKE",
        "CALL",
        "LOCK",
        "RENAME",
        "LOAD",
        "OUTFILE",
        "DUMPFILE",
      ]);
      if (ddlHit) {
        throw new AppError(
          "SQL_FORBIDDEN",
          `Even with writes enabled, keyword is blocked: ${ddlHit}`,
        );
      }
    } else {
      // Read / explain path: block all deny keywords (DML/DDL).
      const hit = containsForbiddenKeyword(
        normalized,
        this.security.deny_keywords,
      );
      if (hit) {
        throw new AppError(
          "SQL_FORBIDDEN",
          `Statement contains forbidden keyword: ${hit}`,
        );
      }
    }

    const tables = extractTableNames(normalized);
    for (const table of tables) {
      const lower = table.toLowerCase();
      if (
        lower === "select" ||
        lower === "dual" ||
        lower === "information_schema" ||
        lower === "performance_schema" ||
        lower === "mysql" ||
        lower === "sys"
      ) {
        continue;
      }
      this.assertTableAllowed(ds, ds.database, table);
    }

    return { sql: normalized, kind };
  }
}
