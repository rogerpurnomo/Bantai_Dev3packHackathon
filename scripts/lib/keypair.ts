import * as fs from "fs";
import * as path from "path";
import { Keypair } from "@solana/web3.js";

/**
 * Loads a Solana CLI keypair file (JSON array of 64 bytes). Errors name the
 * path only, never the file contents.
 */
export function loadKeypair(file: string): Keypair {
  let raw: string;
  try {
    raw = fs.readFileSync(file, "utf8");
  } catch {
    throw new Error(`cannot read keypair file ${file}`);
  }
  let bytes: unknown;
  try {
    bytes = JSON.parse(raw);
  } catch {
    throw new Error(`keypair file ${file} is not a JSON array`);
  }
  if (!Array.isArray(bytes) || bytes.length !== 64 || !bytes.every((b) => Number.isInteger(b) && b >= 0 && b <= 255)) {
    throw new Error(`keypair file ${file} must be a JSON array of 64 bytes`);
  }
  try {
    return Keypair.fromSecretKey(Uint8Array.from(bytes as number[]));
  } catch {
    throw new Error(`keypair file ${file} is not a valid ed25519 keypair`);
  }
}

/**
 * Loads the keypair at `file`, or generates one and writes it with mode 0600
 * (directory 0700). Returns whether it was created. The secret is never logged.
 */
export function loadOrCreateKeypair(file: string): { keypair: Keypair; created: boolean } {
  if (fs.existsSync(file)) return { keypair: loadKeypair(file), created: false };
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  const keypair = Keypair.generate();
  fs.writeFileSync(file, JSON.stringify(Array.from(keypair.secretKey)), { mode: 0o600, flag: "wx" });
  fs.chmodSync(file, 0o600);
  return { keypair, created: true };
}
