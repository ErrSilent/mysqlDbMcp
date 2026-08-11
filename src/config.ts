export interface DbConfig {
  host: string;
  port: number;
  user: string;
  password: string;
  database: string;
  connectionLimit: number;
}

function intFromEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw === "") return fallback;
  const parsed = Number.parseInt(raw, 10);
  if (Number.isNaN(parsed)) {
    throw new Error(`Environment variable ${name} must be an integer, got "${raw}"`);
  }
  return parsed;
}

export function loadDbConfig(): DbConfig {
  return {
    host: process.env.MYSQL_HOST ?? "127.0.0.1",
    port: intFromEnv("MYSQL_PORT", 3306),
    user: process.env.MYSQL_USER ?? "mcp",
    password: process.env.MYSQL_PASSWORD ?? "mcp",
    database: process.env.MYSQL_DATABASE ?? "mcp_demo",
    connectionLimit: intFromEnv("MYSQL_CONNECTION_LIMIT", 5),
  };
}
