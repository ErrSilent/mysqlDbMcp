import type { AppConfig } from "../config/schema.js";
import { AuditLogger } from "../audit/logger.js";
import { SecurityGuard } from "../security/guard.js";
import { PoolManager } from "./pool-manager.js";
import { MetadataService } from "./metadata.js";
import { QueryService } from "./query.js";

export class DbFacade {
  readonly pools: PoolManager;
  readonly guard: SecurityGuard;
  readonly audit: AuditLogger;
  readonly config: AppConfig;

  constructor(config: AppConfig) {
    this.config = config;
    this.pools = new PoolManager(config);
    this.guard = SecurityGuard.fromConfig(config);
    this.audit = new AuditLogger(config.security);
  }

  metadata(datasource?: string): MetadataService {
    const ds = this.pools.getConfig(datasource);
    return new MetadataService(this.pools.getPool(ds.name), ds, this.guard);
  }

  query(datasource?: string): QueryService {
    const ds = this.pools.getConfig(datasource);
    return new QueryService(this.pools.getPool(ds.name), ds, this.guard);
  }

  async close(): Promise<void> {
    await this.pools.close();
  }
}
