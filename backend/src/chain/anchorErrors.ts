// Maps failed-transaction logs to the program error that caused them (design §7.5). Pure.
import { LangErrorCode, LangErrorMessage } from "@anchor-lang/core";

export type MappedError = { code: string; message: string; programId: string };
type Entry = { name: string; msg: string };
export type ErrorTables = Map<string, Map<number, Entry>>;
type IdlLike = { address: string; errors?: { code: number; name: string; msg?: string }[] };

/** Anchor constraint (2000-2019) and account (3000-3017) codes from the anchor 1.2.2 client tables. */
const BUILTINS: Map<number, Entry> = (() => {
  const m = new Map<number, Entry>();
  for (const [name, code] of Object.entries(LangErrorCode as Record<string, number>)) {
    if ((code >= 2000 && code <= 2019) || (code >= 3000 && code <= 3017)) {
      m.set(code, { name: name.charAt(0).toUpperCase() + name.slice(1), msg: LangErrorMessage.get(code) ?? name });
    }
  }
  return m;
})();

export function buildErrorTables(...idls: IdlLike[]): ErrorTables {
  const tables: ErrorTables = new Map();
  for (const idl of idls) {
    const t = new Map<number, Entry>();
    for (const e of idl.errors ?? []) t.set(e.code, { name: e.name, msg: e.msg ?? e.name });
    tables.set(idl.address, t);
  }
  return tables;
}

const INVOKE = /^Program (\w+) invoke \[\d+\]$/;
const ANCHOR_ERROR =
  /^Program log: AnchorError (?:thrown in \S+|occurred|caused by account: \w+)\. Error Code: (\w+)\. Error Number: (\d+)\. Error Message: (.*)$/;
const FAILED = /^Program (\w+) failed: (.*)$/;
const SUCCESS = /^Program (\w+) success$/;

export function mapProgramError(logs: readonly string[] | null | undefined, tables: ErrorTables): MappedError | null {
  const stack: string[] = [];
  let firstFailed: { programId: string; reason: string } | null = null;
  for (const line of logs ?? []) {
    let m: RegExpExecArray | null;
    if ((m = INVOKE.exec(line))) {
      stack.push(m[1]);
      continue;
    }
    if ((m = ANCHOR_ERROR.exec(line))) {
      return { code: m[1], message: m[3].replace(/\.$/, ""), programId: stack.at(-1) ?? "" };
    }
    if ((m = FAILED.exec(line))) {
      if (firstFailed === null) firstFailed = { programId: m[1], reason: m[2] };
      stack.pop();
      continue;
    }
    if ((m = SUCCESS.exec(line))) {
      stack.pop();
      continue;
    }
  }
  const hex = firstFailed ? /custom program error: 0x([0-9a-f]+)/i.exec(firstFailed.reason) : null;
  if (firstFailed && hex) {
    const n = parseInt(hex[1], 16);
    const entry = n < 6000 ? BUILTINS.get(n) : tables.get(firstFailed.programId)?.get(n);
    if (entry) return { code: entry.name, message: entry.msg.replace(/\.$/, ""), programId: firstFailed.programId };
  }
  return null;
}
