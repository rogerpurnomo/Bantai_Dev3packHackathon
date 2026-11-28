import { describe, expect, it } from "vitest";
import { Keypair, PublicKey, SystemProgram, Transaction, TransactionMessage, VersionedTransaction } from "@solana/web3.js";
import bs58 from "bs58";
import { HttpError } from "../src/errors";
import { parseMyr, parsePubkey, parseSignedTx, parseWallet } from "../src/validate";

const code = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return { code: (e as HttpError).code, message: (e as HttpError).message, status: (e as HttpError).status };
  }
  return null;
};

describe("parseMyr", () => {
  it.each(["abc", "0", "-1", "20.001", "10000.01", "", "1e3", " 20", "0.00"])("rejects %j", (v) => {
    expect(code(() => parseMyr(v))?.code).toBe("InvalidAmount");
  });
  it("rejects a missing value", () => {
    expect(code(() => parseMyr(undefined))).toMatchObject({ code: "InvalidAmount", message: "myr is required" });
  });
  it("accepts bounds and numbers", () => {
    expect(parseMyr("10000.00")).toBe(1_000_000n);
    expect(parseMyr("0.01")).toBe(1n);
    expect(parseMyr("20")).toBe(2000n);
    expect(parseMyr(20.5)).toBe(2050n);
    expect(code(() => parseMyr(1e21))?.code).toBe("InvalidAmount");
  });
  it("arrays and objects -> 'myr must be a single value'", () => {
    expect(code(() => parseMyr(["1", "2"]))).toMatchObject({ code: "InvalidAmount", message: "myr must be a single value" });
    expect(code(() => parseMyr({ a: 1 }))).toMatchObject({ code: "InvalidAmount", message: "myr must be a single value" });
  });
});

describe("parsePubkey / parseWallet", () => {
  it("accepts a valid key and names the field", () => {
    const pk = Keypair.generate().publicKey;
    expect(parsePubkey(pk.toBase58(), "pda").equals(pk)).toBe(true);
    expect(code(() => parsePubkey(undefined, "pda"))).toMatchObject({ code: "InvalidPubkey", message: "pda is required" });
    expect(code(() => parsePubkey("not-a-key", "pda"))?.message).toContain("pda");
  });
  it("rejects 31- and 33-byte keys", () => {
    expect(code(() => parsePubkey(bs58.encode(new Uint8Array(31).fill(7)), "k"))?.code).toBe("InvalidPubkey");
    expect(code(() => parsePubkey(bs58.encode(new Uint8Array(33).fill(7)), "k"))?.code).toBe("InvalidPubkey");
  });
  it("parseWallet rejects off-curve (PDA) keys", () => {
    const pda = PublicKey.findProgramAddressSync([Buffer.from("x")], SystemProgram.programId)[0];
    expect(code(() => parseWallet(pda.toBase58(), "account"))).toMatchObject({
      code: "InvalidPubkey",
      message: "account must be a wallet address",
    });
    expect(parseWallet(Keypair.generate().publicKey.toBase58(), "account")).toBeInstanceOf(PublicKey);
  });
});

describe("parseSignedTx", () => {
  const payer = Keypair.generate();
  const ix = SystemProgram.transfer({ fromPubkey: payer.publicKey, toPubkey: payer.publicKey, lamports: 1 });
  const blockhash = "11111111111111111111111111111111";

  it("accepts a legacy transaction", () => {
    const tx = new Transaction({ feePayer: payer.publicKey, blockhash, lastValidBlockHeight: 1 }).add(ix);
    tx.sign(payer);
    const out = parseSignedTx(tx.serialize().toString("base64"));
    expect(out.tx.instructions).toHaveLength(1);
  });
  it("rejects v0, oversize, and non-base64", () => {
    const msg = new TransactionMessage({ payerKey: payer.publicKey, recentBlockhash: blockhash, instructions: [ix] }).compileToV0Message();
    const v0 = Buffer.from(new VersionedTransaction(msg).serialize()).toString("base64");
    expect(code(() => parseSignedTx(v0))).toMatchObject({ code: "InvalidTransaction", message: "only legacy transactions are accepted" });
    expect(code(() => parseSignedTx("A".repeat(1700)))?.code).toBe("InvalidTransaction");
    expect(code(() => parseSignedTx(Buffer.alloc(1300, 1).toString("base64")))?.code).toBe("InvalidTransaction");
    expect(code(() => parseSignedTx("!!!not base64"))?.code).toBe("InvalidTransaction");
    expect(code(() => parseSignedTx(undefined))?.code).toBe("InvalidTransaction");
  });
});
