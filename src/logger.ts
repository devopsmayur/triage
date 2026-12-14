// Minimal structured logger. Every line is JSON so Datadog log pipelines can parse it.

type Level = "debug" | "info" | "warn" | "error";

export type LogFields = Record<string, unknown>;

export interface Logger {
  debug(message: string, fields?: LogFields): void;
  info(message: string, fields?: LogFields): void;
  warn(message: string, fields?: LogFields): void;
  error(message: string, fields?: LogFields): void;
}

function write(level: Level, message: string, fields: LogFields = {}): void {
  if (process.env.LOG_LEVEL === "silent") return;
  const line = JSON.stringify({
    ts: new Date().toISOString(),
    level,
    service: "checkout-api",
    message,
    ...fields,
  });
  if (level === "error" || level === "warn") {
    process.stderr.write(line + "\n");
  } else {
    process.stdout.write(line + "\n");
  }
}

export const logger: Logger = {
  debug: (m, f) => write("debug", m, f),
  info: (m, f) => write("info", m, f),
  warn: (m, f) => write("warn", m, f),
  error: (m, f) => write("error", m, f),
};
