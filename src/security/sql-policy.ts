export type SqlKind = "read" | "write" | "explain" | "unknown";

const READ_ONLY_PREFIX =
  /^\s*(select|show|describe|desc|explain|with)\b/i;

const BUILTIN_FORBIDDEN =
  /\b(insert|update|delete|drop|alter|create|truncate|replace|grant|revoke|call|set|lock|rename|load|outfile|dumpfile|into\s+outfile|into\s+dumpfile)\b/i;

export function normalizeSql(sql: string): string {
  return sql.trim().replace(/;\s*$/, "");
}

export function classifySql(sql: string): SqlKind {
  const trimmed = normalizeSql(sql);
  if (/^\s*explain\b/i.test(trimmed)) return "explain";
  if (READ_ONLY_PREFIX.test(trimmed)) return "read";
  if (
    /^\s*(insert|update|delete|replace)\b/i.test(trimmed)
  ) {
    return "write";
  }
  return "unknown";
}

export function hasMultipleStatements(sql: string): boolean {
  const trimmed = normalizeSql(sql);
  return trimmed.includes(";");
}

export function containsForbiddenKeyword(
  sql: string,
  extraDeny: string[],
): string | null {
  const trimmed = normalizeSql(sql);
  if (BUILTIN_FORBIDDEN.test(trimmed)) {
    const match = trimmed.match(BUILTIN_FORBIDDEN);
    return match?.[0]?.toUpperCase() ?? "FORBIDDEN";
  }
  for (const keyword of extraDeny) {
    const re = new RegExp(`\\b${escapeRegExp(keyword)}\\b`, "i");
    if (re.test(trimmed)) {
      return keyword.toUpperCase();
    }
  }
  return null;
}

export function isIdentifierSafe(name: string): boolean {
  return /^[A-Za-z0-9_]+$/.test(name);
}

/**
 * Best-effort extraction of table references from simple SQL.
 * Used for whitelist checks; when nothing is found, callers decide policy.
 */
export function extractTableNames(sql: string): string[] {
  const trimmed = normalizeSql(sql);
  const names = new Set<string>();

  const fromJoin =
    /\b(?:from|join|update|into|table)\s+`?([A-Za-z0-9_]+)`?(?:\s*\.\s*`?([A-Za-z0-9_]+)`?)?/gi;
  let match: RegExpExecArray | null;
  while ((match = fromJoin.exec(trimmed)) !== null) {
    if (match[2]) {
      names.add(match[2]);
    } else if (match[1]) {
      names.add(match[1]);
    }
  }

  return [...names];
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
