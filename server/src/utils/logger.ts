const SENSITIVE_KEY_PATTERN =
  /(secret|password|token|authorization|private_key|privatekey|md5sig)/i;

const redactValue = (key: string, value: unknown): unknown => {
  if (SENSITIVE_KEY_PATTERN.test(key)) {
    if (typeof value === "string" && value.length > 8 && /md5sig/i.test(key)) {
      return `${value.slice(0, 4)}...${value.slice(-4)}`;
    }
    return "[REDACTED]";
  }

  if (Array.isArray(value)) {
    return value.map((item) => sanitizeMeta(item));
  }

  if (value && typeof value === "object") {
    return sanitizeMeta(value);
  }

  return value;
};

export const sanitizeMeta = (meta: unknown): unknown => {
  if (!meta || typeof meta !== "object") {
    return meta;
  }

  if (meta instanceof Error) {
    return {
      name: meta.name,
      message: meta.message,
    };
  }

  const sanitized: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(meta as Record<string, unknown>)) {
    sanitized[key] = redactValue(key, value);
  }
  return sanitized;
};

const formatLog = (
  level: "INFO" | "WARN" | "ERROR",
  scope: string,
  message: string,
  meta?: Record<string, unknown>,
): string => {
  const payload = {
    timestamp: new Date().toISOString(),
    level,
    scope,
    message,
    ...(meta ? { meta: sanitizeMeta(meta) } : {}),
  };
  return JSON.stringify(payload);
};

export const logger = {
  info(scope: string, message: string, meta?: Record<string, unknown>): void {
    console.info(formatLog("INFO", scope, message, meta));
  },
  warn(scope: string, message: string, meta?: Record<string, unknown>): void {
    console.warn(formatLog("WARN", scope, message, meta));
  },
  error(scope: string, message: string, meta?: Record<string, unknown>): void {
    console.error(formatLog("ERROR", scope, message, meta));
  },
};

export default logger;
