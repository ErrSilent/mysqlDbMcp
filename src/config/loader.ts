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
          `--mode 必须是 "stdio" 或 "http"，当前为 "${value}"`,
        );
      }
      args.mode = value;
      continue;
    }
    if (arg === "--config" || arg === "-c") {
      const value = argv[++i];
      if (!value) {
        throw new AppError("CONFIG_ERROR", "--config 需要指定路径");
      }
      args.configPath = resolve(process.cwd(), value);
      continue;
    }
    throw new AppError("CONFIG_ERROR", `未知参数：${arg}`);
  }

  return args;
}

export function printHelp(): void {
  console.error(`mysqldbmcp — MySQL MCP 服务

用法：
  mysqldbmcp [--mode stdio|http] [--config path/to/config.yaml]

选项：
  -m, --mode     传输模式（覆盖 YAML 中的 server.mode）
  -c, --config   YAML 配置路径（默认：./config/config.yaml）
  -h, --help     显示此帮助
`);
}

export function loadConfig(configPath: string): AppConfig {
  if (!existsSync(configPath)) {
    throw new AppError(
      "CONFIG_ERROR",
      `找不到配置文件：${configPath}。请将 config/config.example.yaml 复制为 config/config.yaml。`,
      { configPath },
    );
  }

  let raw: unknown;
  try {
    const text = readFileSync(configPath, "utf8");
    raw = parseYaml(text);
  } catch (error) {
    throw new AppError("CONFIG_ERROR", `YAML 解析失败：${(error as Error).message}`, {
      configPath,
    });
  }

  const parsed = appConfigSchema.safeParse(raw);
  if (!parsed.success) {
    throw new AppError("CONFIG_ERROR", "配置无效", {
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
        `数据源名称重复：${ds.name}`,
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
