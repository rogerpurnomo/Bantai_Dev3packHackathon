// Runner-agnostic instruction builders shared by tests/bantai.ts (local
// validator) and tests/time.litesvm.ts (LiteSVM). Every builder is pure: it
// returns { ixs, signers } and never touches the network. Rent is passed in by
// the caller. The Program instances sit on a provider whose wallet refuses to
// sign, so nothing here can send a transaction by accident.
import * as fs from "fs";
import * as path from "path";
import { AnchorProvider, BN, Program } from "@anchor-lang/core";
import {
  Connection,
  Keypair,
  PublicKey,
  SystemProgram,
  Transaction,
  TransactionInstruction,
  VersionedTransaction,
} from "@solana/web3.js";
import {
  ASSOCIATED_TOKEN_PROGRAM_ID,
  MINT_SIZE,
  TOKEN_PROGRAM_ID,
  createAssociatedTokenAccountIdempotentInstruction,
  createInitializeMint2Instruction,
  createMintToInstruction,
  getAssociatedTokenAddressSync,
} from "@solana/spl-token";
import paymentIdl from "../target/idl/payment_program.json";
import mockSwapIdl from "../target/idl/mock_swap.json";
import type { PaymentProgram } from "../target/types/payment_program";
import type { MockSwap } from "../target/types/mock_swap";

export type Built = { ixs: TransactionInstruction[]; signers: Keypair[] };

const neverSigns = {
  publicKey: PublicKey.default,
  signTransaction: async <T extends Transaction | VersionedTransaction>(_tx: T): Promise<T> => {
    throw new Error("helpers.ts provider never signs");
  },
  signAllTransactions: async <T extends Transaction | VersionedTransaction>(_txs: T[]): Promise<T[]> => {
    throw new Error("helpers.ts provider never signs");
  },
};
const builderProvider = new AnchorProvider(new Connection("http://127.0.0.1:8899"), neverSigns, {});

export const payment = new Program<PaymentProgram>(paymentIdl as PaymentProgram, builderProvider);
export const mockSwap = new Program<MockSwap>(mockSwapIdl as MockSwap, builderProvider);
export const PAYMENT_ID = payment.programId;
export const MOCK_SWAP_ID = mockSwap.programId;

export const BTC_DECIMALS = 8;
export const INVOICE_TTL_SECS = 900;
export const U64_MAX = (1n << 64n) - 1n;

const bn = (v: bigint | number) => new BN(v.toString());

// ---------- PDAs ----------
export const oraclePda = () => PublicKey.findProgramAddressSync([Buffer.from("oracle")], MOCK_SWAP_ID)[0];
export const poolPda = (mint: PublicKey) =>
  PublicKey.findProgramAddressSync([Buffer.from("pool"), mint.toBuffer()], MOCK_SWAP_ID)[0];
export const vaultPda = (pool: PublicKey) =>
  PublicKey.findProgramAddressSync([Buffer.from("vault"), pool.toBuffer()], MOCK_SWAP_ID)[0];
export const merchantPda = (owner: PublicKey) =>
  PublicKey.findProgramAddressSync([Buffer.from("merchant"), owner.toBuffer()], PAYMENT_ID)[0];
export const invoicePda = (merchant: PublicKey, reference: PublicKey) =>
  PublicKey.findProgramAddressSync(
    [Buffer.from("invoice"), merchant.toBuffer(), reference.toBuffer()],
    PAYMENT_ID,
  )[0];
export const ataOf = (owner: PublicKey, mint: PublicKey) => getAssociatedTokenAddressSync(mint, owner);

/** JS copy of mock-swap's lamports_for_btc: ceil(btcOut * btcUsd * 10 / solUsd). */
export function lamportsFor(btcOut: bigint, solUsd: bigint, btcUsd: bigint): bigint {
  const num = btcOut * btcUsd * 10n;
  return (num + solUsd - 1n) / solUsd;
}

// ---------- SPL ----------
export function createMintIxs(
  payer: Keypair,
  authority: PublicKey,
  rentLamports: number,
  decimals = BTC_DECIMALS,
): Built & { mint: PublicKey } {
  const mint = Keypair.generate();
  return {
    mint: mint.publicKey,
    signers: [payer, mint],
    ixs: [
      SystemProgram.createAccount({
        fromPubkey: payer.publicKey,
        newAccountPubkey: mint.publicKey,
        lamports: rentLamports,
        space: MINT_SIZE,
        programId: TOKEN_PROGRAM_ID,
      }),
      createInitializeMint2Instruction(mint.publicKey, decimals, authority, null),
    ],
  };
}

export function createAtaIx(payer: Keypair, owner: PublicKey, mint: PublicKey): Built & { ata: PublicKey } {
  const ata = ataOf(owner, mint);
  return {
    ata,
    signers: [payer],
    ixs: [createAssociatedTokenAccountIdempotentInstruction(payer.publicKey, ata, owner, mint)],
  };
}

export function mintToIx(mint: PublicKey, destination: PublicKey, authority: Keypair, amount: bigint): Built {
  return { signers: [authority], ixs: [createMintToInstruction(mint, destination, authority.publicKey, amount)] };
}

// ---------- mock-swap ----------
export async function initOracleIx(
  authority: Keypair,
  solUsd: bigint,
  btcUsd: bigint,
  expo: number,
  maxAgeSecs: number,
): Promise<Built> {
  const ix = await mockSwap.methods
    .initializeOracle(bn(solUsd), bn(btcUsd), expo, bn(maxAgeSecs))
    .accountsStrict({
      authority: authority.publicKey,
      oracle: oraclePda(),
      systemProgram: SystemProgram.programId,
    })
    .instruction();
  return { ixs: [ix], signers: [authority] };
}

export async function updatePricesIx(authority: Keypair, solUsd: bigint, btcUsd: bigint): Promise<Built> {
  const ix = await mockSwap.methods
    .updatePrices(bn(solUsd), bn(btcUsd))
    .accountsStrict({ authority: authority.publicKey, oracle: oraclePda() })
    .instruction();
  return { ixs: [ix], signers: [authority] };
}

export async function initPoolIx(authority: Keypair, mint: PublicKey): Promise<Built> {
  const pool = poolPda(mint);
  const ix = await mockSwap.methods
    .initializePool()
    .accountsStrict({
      authority: authority.publicKey,
      btcMint: mint,
      oracle: oraclePda(),
      pool,
      btcVault: vaultPda(pool),
      tokenProgram: TOKEN_PROGRAM_ID,
      systemProgram: SystemProgram.programId,
    })
    .instruction();
  return { ixs: [ix], signers: [authority] };
}

export async function swapIx(
  buyer: Keypair,
  mint: PublicKey,
  destination: PublicKey,
  btcOut: bigint,
  maxLamportsIn: bigint,
): Promise<Built> {
  const pool = poolPda(mint);
  const ix = await mockSwap.methods
    .swapSolForExactBtc(bn(btcOut), bn(maxLamportsIn))
    .accountsStrict({
      buyer: buyer.publicKey,
      oracle: oraclePda(),
      pool,
      btcVault: vaultPda(pool),
      btcMint: mint,
      destination,
      tokenProgram: TOKEN_PROGRAM_ID,
      systemProgram: SystemProgram.programId,
    })
    .instruction();
  return { ixs: [ix], signers: [buyer] };
}

// ---------- payment-program ----------
export async function registerMerchantIx(owner: Keypair, payoutMint: PublicKey, bps: number): Promise<Built> {
  const ix = await payment.methods
    .registerMerchant(bps)
    .accountsStrict({
      owner: owner.publicKey,
      merchant: merchantPda(owner.publicKey),
      payoutMint,
      systemProgram: SystemProgram.programId,
    })
    .instruction();
  return { ixs: [ix], signers: [owner] };
}

export type InvoiceAmounts = { myrSen: bigint; usdCents: bigint; btcAmount: bigint };

/**
 * `merchant` defaults to the signer's Merchant PDA; pass another to test
 * a non-owner signer against someone else's merchant account.
 */
export async function createInvoiceIxs(
  owner: Keypair,
  amounts: InvoiceAmounts,
  opts: { merchant?: PublicKey; reference?: PublicKey } = {},
): Promise<Built & { reference: PublicKey; invoice: PublicKey; merchant: PublicKey }> {
  const merchant = opts.merchant ?? merchantPda(owner.publicKey);
  const reference = opts.reference ?? Keypair.generate().publicKey;
  const invoice = invoicePda(merchant, reference);
  const ix = await payment.methods
    .createInvoice(bn(amounts.myrSen), bn(amounts.usdCents), bn(amounts.btcAmount))
    .accountsStrict({
      owner: owner.publicKey,
      merchant,
      reference,
      invoice,
      systemProgram: SystemProgram.programId,
    })
    .instruction();
  return { ixs: [ix], signers: [owner], reference, invoice, merchant };
}

export type PayArgs = {
  invoice: PublicKey;
  merchantOwner: PublicKey;
  mint: PublicKey;
  reference: PublicKey;
  maxLamportsIn: bigint;
  /** Overrides for negative cases. */
  merchant?: PublicKey;
  merchantBtcAta?: PublicKey;
  /** Prepend the idempotent ATA-create instruction (the backend's /pay tx shape). Default true. */
  createAta?: boolean;
};

export async function payInvoiceIxs(buyer: Keypair, a: PayArgs): Promise<Built> {
  const merchant = a.merchant ?? merchantPda(a.merchantOwner);
  const merchantBtcAta = a.merchantBtcAta ?? ataOf(a.merchantOwner, a.mint);
  const pool = poolPda(a.mint);
  const ixs: TransactionInstruction[] = [];
  if (a.createAta ?? true) {
    ixs.push(
      createAssociatedTokenAccountIdempotentInstruction(
        buyer.publicKey,
        ataOf(a.merchantOwner, a.mint),
        a.merchantOwner,
        a.mint,
        TOKEN_PROGRAM_ID,
        ASSOCIATED_TOKEN_PROGRAM_ID,
      ),
    );
  }
  ixs.push(
    await payment.methods
      .payInvoice(bn(a.maxLamportsIn))
      .accountsStrict({
        buyer: buyer.publicKey,
        invoice: a.invoice,
        merchant,
        merchantBtcAta,
        btcMint: a.mint,
        reference: a.reference,
        oracle: oraclePda(),
        pool,
        btcVault: vaultPda(pool),
        mockSwapProgram: MOCK_SWAP_ID,
        tokenProgram: TOKEN_PROGRAM_ID,
        systemProgram: SystemProgram.programId,
      })
      .instruction(),
  );
  return { ixs, signers: [buyer] };
}

/** `merchant` is the invoice's Merchant PDA (as the backend's cancel-tx builds it); `owner` signs. */
export async function cancelInvoiceIx(owner: Keypair, merchant: PublicKey, invoice: PublicKey): Promise<Built> {
  const ix = await payment.methods
    .cancelInvoice()
    .accountsStrict({ owner: owner.publicKey, merchant, invoice })
    .instruction();
  return { ixs: [ix], signers: [owner] };
}

// ---------- decoding ----------
export const decodeInvoice = (data: Buffer | Uint8Array) =>
  payment.coder.accounts.decode("invoice", Buffer.from(data));
export const decodeMerchant = (data: Buffer | Uint8Array) =>
  payment.coder.accounts.decode("merchant", Buffer.from(data));
export const decodeOracle = (data: Buffer | Uint8Array) =>
  mockSwap.coder.accounts.decode("oracle", Buffer.from(data));

export function statusOf(inv: { status: Record<string, unknown> }): "pending" | "paid" | "cancelled" {
  return Object.keys(inv.status)[0] as "pending" | "paid" | "cancelled";
}

/**
 * With CAPTURE_LOGS=1, writes a failing transaction's real logs to
 * backend/test/fixtures/<name>.json for the backend's error-mapper tests.
 */
export function maybeCaptureFixture(name: string, expectedCode: string, raisedBy: PublicKey, logs: string[]) {
  if (process.env.CAPTURE_LOGS !== "1") return;
  const dir = path.resolve(__dirname, "..", "backend", "test", "fixtures");
  fs.mkdirSync(dir, { recursive: true });
  const body = {
    case: name,
    expected: { code: expectedCode, programId: raisedBy.toBase58() },
    paymentProgramId: PAYMENT_ID.toBase58(),
    mockSwapProgramId: MOCK_SWAP_ID.toBase58(),
    logs,
  };
  fs.writeFileSync(path.join(dir, `${name}.json`), JSON.stringify(body, null, 2) + "\n");
}

/** Pulls `Error Code: <Name>` out of a failed tx's logs, or null. */
export function anchorErrorCode(logs: string[] | undefined | null): string | null {
  for (const l of logs ?? []) {
    const m = /Error Code: (\w+)\./.exec(l);
    if (m) return m[1];
  }
  return null;
}
