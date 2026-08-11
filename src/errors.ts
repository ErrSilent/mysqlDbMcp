export type ErrorCode =
  | "CONFIG_ERROR"
  | "DATASOURCE_NOT_FOUND"
  | "SECURITY_DENIED"
  | "WHITELIST_DENIED"
  | "SQL_FORBIDDEN"
  | "QUERY_TIMEOUT"
  | "QUERY_ERROR"
  | "METADATA_ERROR"
  | "MODULE_DISABLED"
  | "WRITE_DISABLED"
  | "NOT_SUPPORTED"
  | "INTERNAL_ERROR";

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly details?: Record<string, unknown>;

  constructor(
    code: ErrorCode,
    message: string,
    details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.details = details;
  }

  toJSON(): {
    code: ErrorCode;
    message: string;
    details?: Record<string, unknown>;
  } {
    return {
      code: this.code,
      message: this.message,
      ...(this.details ? { details: this.details } : {}),
    };
  }
}

export function toStructuredError(error: unknown): {
  code: ErrorCode;
  message: string;
  details?: Record<string, unknown>;
} {
  if (error instanceof AppError) {
    return error.toJSON();
  }
  if (error instanceof Error) {
    return { code: "INTERNAL_ERROR", message: error.message };
  }
  return { code: "INTERNAL_ERROR", message: String(error) };
}

export function toolErrorResult(error: unknown): {
  isError: true;
  content: Array<{ type: "text"; text: string }>;
} {
  const structured = toStructuredError(error);
  return {
    isError: true,
    content: [{ type: "text", text: JSON.stringify(structured, null, 2) }],
  };
}

export function toolOkResult(payload: unknown): {
  content: Array<{ type: "text"; text: string }>;
} {
  const text =
    typeof payload === "string" ? payload : JSON.stringify(payload, null, 2);
  return { content: [{ type: "text", text }] };
}
