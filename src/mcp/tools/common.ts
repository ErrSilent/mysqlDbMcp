import { z } from "zod";

export const datasourceArg = z
  .string()
  .min(1)
  .optional()
  .describe("Datasource name from config. Defaults to the first configured source.");

export const databaseArg = z
  .string()
  .min(1)
  .optional()
  .describe("Database/schema name. Defaults to the datasource default database.");

export const tableArg = z
  .string()
  .min(1)
  .describe("Table name.");

export const sqlArg = z.string().min(1).describe("SQL statement.");

export const paramsArg = z
  .array(z.union([z.string(), z.number(), z.boolean(), z.null()]))
  .optional()
  .describe("Bound parameters for placeholders (?) — preferred to avoid SQL injection.");

export const limitArg = z
  .number()
  .int()
  .positive()
  .optional()
  .describe("Max rows to return (capped by security.max_rows).");
