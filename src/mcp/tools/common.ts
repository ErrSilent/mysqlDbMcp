import { z } from "zod";

export const datasourceArg = z
  .string()
  .min(1)
  .optional()
  .describe("数据源名称，来自配置。缺省为第一个已配置的数据源。");

export const databaseArg = z
  .string()
  .min(1)
  .optional()
  .describe("数据库 / schema 名称。缺省为该数据源的默认库。");

export const tableArg = z.string().min(1).describe("表名。");

export const sqlArg = z.string().min(1).describe("SQL 语句。");

export const paramsArg = z
  .array(z.union([z.string(), z.number(), z.boolean(), z.null()]))
  .optional()
  .describe("绑定到 ? 占位符的参数。优先使用参数化查询，避免拼接 SQL。");

export const limitArg = z
  .number()
  .int()
  .positive()
  .optional()
  .describe("最多返回的行数（不超过 security.max_rows）。");
