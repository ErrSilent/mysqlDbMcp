import { appendFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import type { SecurityConfig } from "../config/schema.js";

export interface AuditEvent {
  ts: string;
  tool: string;
  datasource?: string;
  status: "ok" | "error";
  duration_ms: number;
  error_code?: string;
  input_summary?: Record<string, unknown>;
  message?: string;
}

export class AuditLogger {
  private readonly enabled: boolean;
  private readonly path: string;

  constructor(security: SecurityConfig) {
    this.enabled = security.audit.enabled;
    this.path = resolve(process.cwd(), security.audit.path);
    if (this.enabled) {
      mkdirSync(dirname(this.path), { recursive: true });
    }
  }

  log(event: AuditEvent): void {
    if (!this.enabled) return;
    const line = JSON.stringify(event);
    appendFileSync(this.path, `${line}\n`, { encoding: "utf8" });
  }

  async wrap<T>(
    tool: string,
    input: Record<string, unknown> | undefined,
    fn: () => Promise<T>,
  ): Promise<T> {
    const started = Date.now();
    const datasource =
      typeof input?.datasource === "string" ? input.datasource : undefined;
    try {
      const result = await fn();
      this.log({
        ts: new Date().toISOString(),
        tool,
        datasource,
        status: "ok",
        duration_ms: Date.now() - started,
        input_summary: summarizeInput(input),
      });
      return result;
    } catch (error) {
      const err = error as { code?: string; message?: string };
      this.log({
        ts: new Date().toISOString(),
        tool,
        datasource,
        status: "error",
        duration_ms: Date.now() - started,
        error_code: err.code ?? "INTERNAL_ERROR",
        message: err.message,
        input_summary: summarizeInput(input),
      });
      throw error;
    }
  }
}

function summarizeInput(
  input: Record<string, unknown> | undefined,
): Record<string, unknown> | undefined {
  if (!input) return undefined;
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    if (key === "password" || key === "auth_token") {
      out[key] = "***";
      continue;
    }
    if (typeof value === "string" && value.length > 500) {
      out[key] = `${value.slice(0, 500)}…`;
      continue;
    }
    out[key] = value;
  }
  return out;
}
