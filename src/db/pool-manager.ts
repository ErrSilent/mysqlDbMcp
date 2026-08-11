import mysql from "mysql2/promise";
import type { AppConfig, DatasourceConfig } from "../config/schema.js";
import { AppError } from "../errors.js";

export class PoolManager {
  private readonly pools = new Map<string, mysql.Pool>();
  private readonly configs = new Map<string, DatasourceConfig>();
  readonly defaultName: string;

  constructor(config: AppConfig) {
    this.defaultName = config.datasources[0].name;
    for (const ds of config.datasources) {
      this.configs.set(ds.name, ds);
      this.pools.set(
        ds.name,
        mysql.createPool({
          host: ds.host,
          port: ds.port,
          user: ds.user,
          password: ds.password,
          database: ds.database,
          connectionLimit: ds.pool.connection_limit,
          waitForConnections: ds.pool.wait_for_connections,
          queueLimit: ds.pool.queue_limit,
          multipleStatements: false,
          namedPlaceholders: false,
          dateStrings: true,
        }),
      );
    }
  }

  list(): Array<{
    name: string;
    host: string;
    port: number;
    database: string;
    mysql_version_hint?: string;
    force_readonly: boolean;
  }> {
    return [...this.configs.values()].map((ds) => ({
      name: ds.name,
      host: ds.host,
      port: ds.port,
      database: ds.database,
      mysql_version_hint: ds.mysql_version_hint,
      force_readonly: ds.force_readonly,
    }));
  }

  getConfig(name?: string): DatasourceConfig {
    const key = name ?? this.defaultName;
    const ds = this.configs.get(key);
    if (!ds) {
      throw new AppError("DATASOURCE_NOT_FOUND", `Datasource not found: ${key}`, {
        available: [...this.configs.keys()],
      });
    }
    return ds;
  }

  getPool(name?: string): mysql.Pool {
    const key = name ?? this.defaultName;
    const pool = this.pools.get(key);
    if (!pool) {
      throw new AppError("DATASOURCE_NOT_FOUND", `Datasource not found: ${key}`, {
        available: [...this.pools.keys()],
      });
    }
    return pool;
  }

  async pingAll(): Promise<void> {
    for (const [name, pool] of this.pools) {
      const conn = await pool.getConnection();
      try {
        await conn.ping();
      } catch (error) {
        throw new AppError(
          "QUERY_ERROR",
          `Failed to ping datasource "${name}": ${(error as Error).message}`,
        );
      } finally {
        conn.release();
      }
    }
  }

  async close(): Promise<void> {
    await Promise.all([...this.pools.values()].map((p) => p.end()));
  }
}
