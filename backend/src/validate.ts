// Input validators for the HTTP boundary (design §7.4, FR-27). Pure.
import bs58 from "bs58";
import { PublicKey, Transaction } from "@solana/web3.js";
import { badRequest } from "./errors";

const BASE58_32 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const MYR_RE = /^\d{1,5}(\.\d{1,2})?$/;
const BASE64_RE = /^[A-Za-z0-9+/]+={0,2}$/;
export const MAX_MYR_SEN = 1_000_000n; // RM 10,000.00
export const MAX_TX_BYTES = 1232;
export const MAX_TX_BASE64_CHARS = 1644;

/** Base58 string that decodes to exactly 32 bytes. Format only (PDAs allowed). */
export function parsePubkey(v: unknown, field: string): PublicKey {
  if (v === undefined || v === null || v === "") throw badRequest("InvalidPubkey", `${field} is required`);
  if (typeof v !== "string" || !BASE58_32.test(v)) {
    throw badRequest("InvalidPubkey", `${field} must be a base58 public key`);
  }
  let bytes: Uint8Array;
  try {
    bytes = bs58.decode(v);
  } catch {
    throw badRequest("InvalidPubkey", `${field} must be a base58 public key`);
  }
  if (bytes.length !== 32) throw badRequest("InvalidPubkey", `${field} must be a base58 public key`);
  return new PublicKey(bytes);
}

/** parsePubkey plus on-curve: used for fee payers, which a PDA cannot be. */
export function parseWallet(v: unknown, field: string): PublicKey {
  const pk = parsePubkey(v, field);
  if (!PublicKey.isOnCurve(pk.toBytes())) throw badRequest("InvalidPubkey", `${field} must be a wallet address`);
  return pk;
}

/** Exact decimal MYR -> sen (bigint), 0.01 to 10,000.00. No floats. */
export function parseMyr(v: unknown): bigint {
  if (v === undefined) throw badRequest("InvalidAmount", "myr is required");
  if (typeof v !== "string" && typeof v !== "number") throw badRequest("InvalidAmount", "myr must be a single value");
  const s = typeof v === "number" ? String(v) : v;
  const m = MYR_RE.exec(s);
  if (!m) throw badRequest("InvalidAmount", "myr must be a decimal amount with at most 2 decimals");
  const [int, frac = ""] = s.split(".");
  const sen = BigInt(int) * 100n + BigInt(frac.padEnd(2, "0"));
  if (sen < 1n || sen > MAX_MYR_SEN) throw badRequest("InvalidAmount", "myr must be between 0.01 and 10000.00");
  return sen;
}

/** Reads the compact-u16 signature count and returns the offset of the message. */
function messageOffset(bytes: Uint8Array): number | null {
  let count = 0;
  let shift = 0;
  let i = 0;
  for (; i < 3; i++) {
    if (i >= bytes.length) return null;
    const b = bytes[i];
    count |= (b & 0x7f) << shift;
    shift += 7;
    if ((b & 0x80) === 0) break;
  }
  const off = i + 1 + count * 64;
  return off < bytes.length ? off : null;
}

/** Base64 legacy transaction, at most 1232 bytes. v0 messages are rejected. */
export function parseSignedTx(v: unknown): { tx: Transaction; bytes: Buffer } {
  const bad = (msg: string) => badRequest("InvalidTransaction", msg);
  if (typeof v !== "string" || v.length === 0) throw bad("transaction is required");
  if (v.length > MAX_TX_BASE64_CHARS || !BASE64_RE.test(v)) throw bad("transaction must be base64 (at most 1232 bytes)");
  const bytes = Buffer.from(v, "base64");
  if (bytes.length === 0 || bytes.length > MAX_TX_BYTES) throw bad("transaction must be at most 1232 bytes");
  const off = messageOffset(bytes);
  if (off === null) throw bad("transaction could not be decoded");
  if ((bytes[off] & 0x80) !== 0) throw bad("only legacy transactions are accepted");
  let tx: Transaction;
  try {
    tx = Transaction.from(bytes);
  } catch {
    throw bad("transaction could not be decoded");
  }
  return { tx, bytes };
}
