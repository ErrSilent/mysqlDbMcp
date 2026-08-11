import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { parse as parseYaml } from "yaml";
import { AppError } from "../errors.js";
import { appConfigSchema, type AppConfig } from "./schema.js";

export interface CliArgs {
  mode?: "stdio" | "http";
  configPath: string;
  help?: boolean;
}

export function parseCliArgs(argv: string[] = process.argv.slice(2)): CliArgs {
  const args: CliArgs = {
    configPath: resolve(process.cwd(), "config/config.yaml"),
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") {
      args.help = true;
      continue;
    }
    if (arg === "--mode" || arg === "-m") {
      const value = argv[++i];
      if (value !== "stdio" && value !== "http") {
        throw new AppError(
          "CONFIG_ERROR",
          `--mode must be "stdio" or "http", got "${value}"`,
        );
      }
      args.mode = value;
      continue;
    }
    if (arg === "--config" || arg === "-c") {
      const value = argv[++i];
      if (!value) {
        throw new AppError("CONFIG_ERROR", "--config requires a path");
      }
      args.configPath = resolve(process.cwd(), value);
      continue;
    }
    throw new AppError("CONFIG_ERROR", `Unknown argument: ${arg}`);
  }

  return args;
}

export function printHelp(): void {
  console.error(`mysqldbmcp — MySQL MCP server

Usage:
  mysqldbmcp [--mode stdio|http] [--config path/to/config.yaml]

Options:
  -m, --mode     Transport mode (overrides YAML server.mode)
  -c, --config   Path to YAML config (default: ./config/config.yaml)
  -h, --help     Show this help
`);
}

export function loadConfig(configPath: string): AppConfig {
  if (!existsSync(configPath)) {
    throw new AppError(
      "CONFIG_ERROR",
      `Config file not found: ${configPath}. Copy config/config.example.yaml to config/config.yaml.`,
      { configPath },
    );
  }

  let raw: unknown;
  try {
    const text = readFileSync(configPath, "utf8");
    raw = parseYaml(text);
  } catch (error) {
    throw new AppError("CONFIG_ERROR", `Failed to parse YAML: ${(error as Error).message}`, {
      configPath,
    });
  }

  const parsed = appConfigSchema.safeParse(raw);
  if (!parsed.success) {
    throw new AppError("CONFIG_ERROR", "Invalid configuration", {
      issues: parsed.error.issues.map((i) => ({
        path: i.path.join("."),
        message: i.message,
      })),
    });
  }

  const names = new Set<string>();
  for (const ds of parsed.data.datasources) {
    if (names.has(ds.name)) {
      throw new AppError(
        "CONFIG_ERROR",
        `Duplicate datasource name: ${ds.name}`,
      );
    }
    names.add(ds.name);
  }

  return parsed.data;
}

export function resolveMode(
  cliMode: "stdio" | "http" | undefined,
  config: AppConfig,
): "stdio" | "http" {
  return cliMode ?? config.server.mode;
}
