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
      throw new AppError("DATASOURCE_NOT_FOUND", "未配置任何数据源");
    }
    const ds = this.datasources.get(key);
    if (!ds) {
      throw new AppError(
        "DATASOURCE_NOT_FOUND",
        `未找到数据源：${key}`,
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
        `非法的${kind === "database" ? "数据库" : "表"}标识符：${value}`,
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
        `数据库「${database}」不在数据源「${ds.name}」的白名单中`,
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
        `表「${table}」不在数据源「${ds.name}」的白名单中`,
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
      throw new AppError("SQL_FORBIDDEN", "SQL 不能为空");
    }
    if (hasMultipleStatements(normalized)) {
      throw new AppError(
        "SQL_FORBIDDEN",
        "不允许一次执行多条语句",
      );
    }

    const kind = classifySql(normalized);
    const writeOk = this.isWriteAllowedFor(ds);

    if (kind === "unknown") {
      throw new AppError(
        "SQL_FORBIDDEN",
        "仅允许 SELECT/SHOW/DESCRIBE/EXPLAIN/WITH，以及已显式开启的写入",
      );
    }

    if (kind === "write") {
      if (!writeOk) {
        throw new AppError(
          "WRITE_DISABLED",
          "写入已关闭。需要同时设置 security.readonly=false、security.allow_write=true，以及 datasource.force_readonly=false。",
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
          `即使已开启写入，该关键字仍被拦截：${ddlHit}`,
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
          `语句包含被禁止的关键字：${hit}`,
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
