import { z } from "zod";

const poolSchema = z.object({
  connection_limit: z.number().int().positive().default(5),
  wait_for_connections: z.boolean().default(true),
  queue_limit: z.number().int().nonnegative().default(0),
});

const whitelistSchema = z.object({
  databases: z.array(z.string().min(1)).default(["*"]),
  tables: z.array(z.string().min(1)).default(["*"]),
});

const datasourceSchema = z.object({
  name: z.string().min(1),
  host: z.string().min(1),
  port: z.number().int().positive().default(3306),
  user: z.string().min(1),
  password: z.string().default(""),
  database: z.string().min(1),
  mysql_version_hint: z.enum(["5.7", "8.0"]).optional(),
  pool: poolSchema.default({}),
  whitelist: whitelistSchema.default({}),
  force_readonly: z.boolean().default(true),
});

const auditSchema = z.object({
  enabled: z.boolean().default(true),
  path: z.string().min(1).default("./logs/audit.jsonl"),
});

const securitySchema = z.object({
  readonly: z.boolean().default(true),
  allow_write: z.boolean().default(false),
  max_rows: z.number().int().positive().default(200),
  query_timeout_ms: z.number().int().positive().default(15000),
  deny_keywords: z.array(z.string()).default([
    "DROP",
    "ALTER",
    "TRUNCATE",
    "UPDATE",
    "DELETE",
    "INSERT",
    "CREATE",
    "REPLACE",
    "GRANT",
    "REVOKE",
    "CALL",
    "LOCK",
    "RENAME",
    "LOAD",
    "OUTFILE",
    "DUMPFILE",
  ]),
  audit: auditSchema.default({}),
});

const httpSchema = z.object({
  host: z.string().default("127.0.0.1"),
  port: z.number().int().positive().default(3100),
  path: z.string().default("/mcp"),
  auth_token: z.string().default(""),
});

const serverSchema = z.object({
  mode: z.enum(["stdio", "http"]).default("stdio"),
  log_level: z.enum(["debug", "info", "warn", "error"]).default("info"),
  http: httpSchema.default({}),
});

const moduleToggleSchema = z.object({
  enabled: z.boolean().default(false),
});

const modulesSchema = z.object({
  slow_sql: moduleToggleSchema.default({}),
  health_check: moduleToggleSchema.default({}),
  test_data: moduleToggleSchema.default({}),
  vector_search: moduleToggleSchema.default({}),
});

export const appConfigSchema = z.object({
  server: serverSchema.default({}),
  security: securitySchema.default({}),
  datasources: z.array(datasourceSchema).min(1),
  modules: modulesSchema.default({}),
});

export type AppConfig = z.infer<typeof appConfigSchema>;
export type DatasourceConfig = z.infer<typeof datasourceSchema>;
export type SecurityConfig = z.infer<typeof securitySchema>;
export type ModulesConfig = z.infer<typeof modulesSchema>;
