// JSON-line logger. Callers pass only safe fields: never secrets, request
// headers or transaction bytes (design §7.2, §7.5).
export type Level = "info" | "warn" | "error";
export type LogFields = Record<string, unknown>;
type Sink = (level: Level, line: string) => void;

const defaultSink: Sink = (level, line) => {
  if (level === "info") process.stdout.write(line + "\n");
  else process.stderr.write(line + "\n");
};
let sink: Sink = defaultSink;

/** Tests swap the sink to capture lines; pass nothing to restore stdout/stderr. */
export function setLogSink(next?: Sink): void {
  sink = next ?? defaultSink;
}

const replacer = (_k: string, v: unknown) => (typeof v === "bigint" ? v.toString() : v);

function write(level: Level, msg: string, fields: LogFields = {}): void {
  sink(level, JSON.stringify({ ts: new Date().toISOString(), level, msg, ...fields }, replacer));
}

export const log = {
  info: (msg: string, fields?: LogFields) => write("info", msg, fields),
  warn: (msg: string, fields?: LogFields) => write("warn", msg, fields),
  error: (msg: string, fields?: LogFields) => write("error", msg, fields),
};
