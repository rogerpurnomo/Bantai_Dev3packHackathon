// Local-validator suite (anchor test --validator legacy). Design §9.1 cases
// a, b, c, c2, d, f1, f2, f3, g, h, i, j, k. Clock-dependent cases live in
// time.litesvm.ts.
import { AnchorProvider, EventParser } from "@anchor-lang/core";
import {
  Connection,
  Keypair,
  LAMPORTS_PER_SOL,
  PublicKey,
  SendTransactionError,
  Transaction,
  TransactionInstruction,
  sendAndConfirmTransaction,
} from "@solana/web3.js";
import { ACCOUNT_SIZE, MINT_SIZE, getAccount } from "@solana/spl-token";
import { expect } from "chai";
import {
  MOCK_SWAP_ID,
  PAYMENT_ID,
  U64_MAX,
  anchorErrorCode,
  ataOf,
  cancelInvoiceIx,
  createAtaIx,
  createInvoiceIxs,
  createMintIxs,
  decodeInvoice,
  decodeMerchant,
  decodeOracle,
  initOracleIx,
  initPoolIx,
  lamportsFor,
  maybeCaptureFixture,
  merchantPda,
  mintToIx,
  oraclePda,
  payInvoiceIxs,
  payment,
  poolPda,
  registerMerchantIx,
  statusOf,
  swapIx,
  updatePricesIx,
  vaultPda,
} from "./helpers";

const SOL_USD = 150n * 10n ** 8n;
const BTC_USD = 90_000n * 10n ** 8n;
const AMOUNTS = { myrSen: 2000n, usdCents: 455n, btcAmount: 5056n };
const LAMPORTS_IN = lamportsFor(AMOUNTS.btcAmount, SOL_USD, BTC_USD); // 30_336_000

describe("bantai (local validator)", () => {
  const provider = AnchorProvider.env();
  const conn = new Connection(provider.connection.rpcEndpoint, "confirmed");
  const admin = (provider.wallet as unknown as { payer: Keypair }).payer;
  const merchantA = Keypair.generate();
  const merchantB = Keypair.generate();
  const buyer = Keypair.generate();
  const stranger = Keypair.generate();
  let mint: PublicKey;
  let pool: PublicKey;
  let vault: PublicKey;

  // ---- send adapter: signers[0] is the fee payer ----
  async function send(ixs: TransactionInstruction[], signers: Keypair[]): Promise<string> {
    const unique = signers.filter((s, i) => signers.findIndex((t) => t.publicKey.equals(s.publicKey)) === i);
    const tx = new Transaction().add(...ixs);
    tx.feePayer = unique[0].publicKey;
    return sendAndConfirmTransaction(conn, tx, unique, { commitment: "confirmed" });
  }

  async function failLogs(ixs: TransactionInstruction[], signers: Keypair[]): Promise<string[]> {
    try {
      await send(ixs, signers);
    } catch (e) {
      if (e instanceof SendTransactionError) {
        return e.logs ?? (await e.getLogs(conn)) ?? [];
      }
      throw e;
    }
    throw new Error("transaction unexpectedly succeeded");
  }

  async function expectAnchorError(
    b: { ixs: TransactionInstruction[]; signers: Keypair[] },
    code: string,
    fixture?: { name: string; raisedBy: PublicKey },
  ) {
    const logs = await failLogs(b.ixs, b.signers);
    expect(anchorErrorCode(logs), logs.join("\n")).to.equal(code);
    if (fixture) maybeCaptureFixture(fixture.name, code, fixture.raisedBy, logs);
  }

  // ---- reads ----
  async function invoiceOf(pk: PublicKey) {
    const info = await conn.getAccountInfo(pk, "confirmed");
    if (!info) throw new Error(`invoice ${pk.toBase58()} missing`);
    return decodeInvoice(info.data);
  }
  async function tokenAmount(ata: PublicKey): Promise<bigint | null> {
    try {
      return (await getAccount(conn, ata, "confirmed")).amount;
    } catch {
      return null;
    }
  }
  const lamportsOf = (pk: PublicKey) => conn.getBalance(pk, "confirmed").then(BigInt);

  /** AC 7: everything a failed payment could touch. */
  async function snapshot(invoice?: PublicKey) {
    return {
      status: invoice ? statusOf(await invoiceOf(invoice)) : null,
      merchantAta: await tokenAmount(ataOf(merchantA.publicKey, mint)),
      poolLamports: await lamportsOf(pool),
      vault: await tokenAmount(vault),
    };
  }

  async function newInvoice(owner = merchantA, amounts = AMOUNTS) {
    const b = await createInvoiceIxs(owner, amounts);
    await send(b.ixs, b.signers);
    return b;
  }

  const payFor = (inv: { invoice: PublicKey; reference: PublicKey }, max = LAMPORTS_IN, extra = {}) =>
    payInvoiceIxs(buyer, {
      invoice: inv.invoice,
      reference: inv.reference,
      merchantOwner: merchantA.publicKey,
      mint,
      maxLamportsIn: max,
      ...extra,
    });

  before(async () => {
    for (const kp of [merchantA, merchantB, buyer, stranger]) {
      const sig = await conn.requestAirdrop(kp.publicKey, 100 * LAMPORTS_PER_SOL);
      const bh = await conn.getLatestBlockhash("confirmed");
      await conn.confirmTransaction({ signature: sig, ...bh }, "confirmed");
    }
    const m = createMintIxs(admin, admin.publicKey, await conn.getMinimumBalanceForRentExemption(MINT_SIZE));
    await send(m.ixs, m.signers);
    mint = m.mint;
    pool = poolPda(mint);
    vault = vaultPda(pool);

    const o = await initOracleIx(admin, SOL_USD, BTC_USD, -8, 3600);
    await send(o.ixs, o.signers);
    const p = await initPoolIx(admin, mint);
    await send(p.ixs, p.signers);
    const l = mintToIx(mint, vault, admin, 100_000_000n);
    await send(l.ixs, l.signers);

    for (const kp of [merchantA, merchantB]) {
      const r = await registerMerchantIx(kp, mint, 200);
      await send(r.ixs, r.signers);
    }
  });

  it("a: register is one-shot per owner and caps slippage", async () => {
    const info = await conn.getAccountInfo(merchantPda(merchantA.publicKey), "confirmed");
    const m = decodeMerchant(info!.data);
    expect(m.owner.toBase58()).to.equal(merchantA.publicKey.toBase58());
    expect(m.payoutMint.toBase58()).to.equal(mint.toBase58());
    expect(m.defaultSlippageBps).to.equal(200);

    const again = await registerMerchantIx(merchantA, mint, 200);
    const logs = await failLogs(again.ixs, again.signers);
    expect(logs.join("\n")).to.match(/already in use/);

    const tooHigh = await registerMerchantIx(stranger, mint, 1001);
    await expectAnchorError(tooHigh, "InvalidSlippage");
  });

  it("b: create_invoice stores the quote; rejects non-owner and zero amounts", async () => {
    const b = await newInvoice();
    const inv = await invoiceOf(b.invoice);
    expect(inv.merchant.toBase58()).to.equal(merchantPda(merchantA.publicKey).toBase58());
    expect(inv.reference.toBase58()).to.equal(b.reference.toBase58());
    expect(inv.myrSen.toString()).to.equal("2000");
    expect(inv.usdCents.toString()).to.equal("455");
    expect(inv.btcAmount.toString()).to.equal("5056");
    expect(inv.slippageBps).to.equal(200);
    expect(inv.expiresAt.sub(inv.createdAt).toNumber()).to.equal(900);
    expect(statusOf(inv)).to.equal("pending");

    const nonOwner = await createInvoiceIxs(stranger, AMOUNTS, { merchant: merchantPda(merchantA.publicKey) });
    await expectAnchorError(nonOwner, "Unauthorized");

    const zero = await createInvoiceIxs(merchantA, { ...AMOUNTS, btcAmount: 0n });
    await expectAnchorError(zero, "InvalidAmount");
  });

  let paidInvoice: { invoice: PublicKey; reference: PublicKey };

  it("c: happy pay (ATA create + pay in one tx) credits exactly btc_amount and marks Paid", async () => {
    const inv = await newInvoice();
    const ata = ataOf(merchantA.publicKey, mint);
    expect(await tokenAmount(ata)).to.equal(null);
    const buyerBefore = await lamportsOf(buyer.publicKey);
    const poolBefore = await lamportsOf(pool);

    const b = await payFor(inv, (LAMPORTS_IN * 10200n + 9999n) / 10000n);
    const sig = await send(b.ixs, b.signers);

    const tx = await conn.getTransaction(sig, { commitment: "confirmed", maxSupportedTransactionVersion: 0 });
    const fee = BigInt(tx!.meta!.fee);
    const ataRent = BigInt(await conn.getMinimumBalanceForRentExemption(ACCOUNT_SIZE));

    expect(await tokenAmount(ata)).to.equal(AMOUNTS.btcAmount);
    expect((await lamportsOf(pool)) - poolBefore).to.equal(LAMPORTS_IN);
    expect(buyerBefore - (await lamportsOf(buyer.publicKey))).to.equal(LAMPORTS_IN + fee + ataRent);
    expect(statusOf(await invoiceOf(inv.invoice))).to.equal("paid");

    const events = [...new EventParser(PAYMENT_ID, payment.coder).parseLogs(tx!.meta!.logMessages!)];
    const ev = events.find((e) => e.name === "paymentEvent");
    expect(ev, JSON.stringify(events.map((e) => e.name))).to.not.equal(undefined);
    expect(ev!.data.invoice.toBase58()).to.equal(inv.invoice.toBase58());
    expect(ev!.data.merchant.toBase58()).to.equal(merchantPda(merchantA.publicKey).toBase58());
    expect(ev!.data.buyer.toBase58()).to.equal(buyer.publicKey.toBase58());
    expect(ev!.data.reference.toBase58()).to.equal(inv.reference.toBase58());
    expect(ev!.data.myrSen.toString()).to.equal("2000");
    expect(ev!.data.usdCents.toString()).to.equal("455");
    expect(ev!.data.btcAmount.toString()).to.equal("5056");
    expect(ev!.data.lamportsPaid.toString()).to.equal(LAMPORTS_IN.toString());
    paidInvoice = inv;
  });

  it("c2: pay when the ATA exists costs exactly lamports_in + fee", async () => {
    const inv = await newInvoice();
    const ata = ataOf(merchantA.publicKey, mint);
    const ataBefore = (await tokenAmount(ata))!;
    const buyerBefore = await lamportsOf(buyer.publicKey);
    const poolBefore = await lamportsOf(pool);

    const b = await payFor(inv);
    const sig = await send(b.ixs, b.signers);
    const tx = await conn.getTransaction(sig, { commitment: "confirmed", maxSupportedTransactionVersion: 0 });
    const fee = BigInt(tx!.meta!.fee);

    expect(buyerBefore - (await lamportsOf(buyer.publicKey))).to.equal(LAMPORTS_IN + fee);
    expect((await lamportsOf(pool)) - poolBefore).to.equal(LAMPORTS_IN);
    expect((await tokenAmount(ata))! - ataBefore).to.equal(AMOUNTS.btcAmount);
    expect(statusOf(await invoiceOf(inv.invoice))).to.equal("paid");
  });

  it("d: paying a Paid invoice again fails InvoiceNotPending with no state change", async () => {
    const before = await snapshot(paidInvoice.invoice);
    await expectAnchorError(await payFor(paidInvoice, U64_MAX, { createAta: false }), "InvoiceNotPending", {
      name: "invoice-not-pending",
      raisedBy: PAYMENT_ID,
    });
    expect(await snapshot(paidInvoice.invoice)).to.deep.equal(before);
  });

  it("f1: merchant account must match the invoice", async () => {
    const inv = await newInvoice();
    const before = await snapshot(inv.invoice);
    await expectAnchorError(
      await payFor(inv, LAMPORTS_IN, { createAta: false, merchant: merchantPda(merchantB.publicKey) }),
      "InvalidMerchant",
    );
    expect(await snapshot(inv.invoice)).to.deep.equal(before);
  });

  it("f2: destination must be the merchant's canonical ATA", async () => {
    const inv = await newInvoice();
    const strangerAta = createAtaIx(stranger, stranger.publicKey, mint);
    await send(strangerAta.ixs, strangerAta.signers);
    const before = await snapshot(inv.invoice);
    const strangerBefore = await tokenAmount(strangerAta.ata);
    await expectAnchorError(
      await payFor(inv, LAMPORTS_IN, { createAta: false, merchantBtcAta: strangerAta.ata }),
      "InvalidMerchantAta",
      { name: "invalid-merchant-ata", raisedBy: PAYMENT_ID },
    );
    expect(await snapshot(inv.invoice)).to.deep.equal(before);
    expect(await tokenAmount(strangerAta.ata)).to.equal(strangerBefore);
  });

  it("f3: reference must match the invoice", async () => {
    const inv = await newInvoice();
    const before = await snapshot(inv.invoice);
    await expectAnchorError(
      await payFor({ invoice: inv.invoice, reference: Keypair.generate().publicKey }, LAMPORTS_IN, {
        createAta: false,
      }),
      "InvalidReference",
    );
    expect(await snapshot(inv.invoice)).to.deep.equal(before);
  });

  it("g: max_lamports_in below the price fails MaxInputExceeded (inside the CPI)", async () => {
    const inv = await newInvoice();
    const before = await snapshot(inv.invoice);
    const buyerBefore = await lamportsOf(buyer.publicKey);
    await expectAnchorError(await payFor(inv, LAMPORTS_IN - 1n, { createAta: false }), "MaxInputExceeded", {
      name: "max-input-exceeded",
      raisedBy: MOCK_SWAP_ID,
    });
    expect(await snapshot(inv.invoice)).to.deep.equal(before);
    // Preflight rejects the tx, so the buyer is not even charged a fee.
    expect(await lamportsOf(buyer.publicKey)).to.equal(buyerBefore);
  });

  it("h: btc_amount above vault liquidity fails InsufficientLiquidity", async () => {
    const inv = await newInvoice(merchantA, { ...AMOUNTS, btcAmount: 200_000_000n });
    const before = await snapshot(inv.invoice);
    await expectAnchorError(await payFor(inv, U64_MAX, { createAta: false }), "InsufficientLiquidity", {
      name: "insufficient-liquidity",
      raisedBy: MOCK_SWAP_ID,
    });
    expect(await snapshot(inv.invoice)).to.deep.equal(before);
  });

  it("i: only the owner cancels; cancelled invoices cannot be paid or re-cancelled", async () => {
    const inv = await newInvoice();
    const merchantAPda = merchantPda(merchantA.publicKey);

    const before = await snapshot(inv.invoice);
    await expectAnchorError(await cancelInvoiceIx(stranger, merchantAPda, inv.invoice), "Unauthorized", {
      name: "cancel-unauthorized",
      raisedBy: PAYMENT_ID,
    });
    expect(await snapshot(inv.invoice)).to.deep.equal(before);

    const ok = await cancelInvoiceIx(merchantA, merchantAPda, inv.invoice);
    await send(ok.ixs, ok.signers);
    expect(statusOf(await invoiceOf(inv.invoice))).to.equal("cancelled");

    const afterCancel = await snapshot(inv.invoice);
    await expectAnchorError(await payFor(inv, LAMPORTS_IN, { createAta: false }), "InvoiceNotPending");
    expect(await snapshot(inv.invoice)).to.deep.equal(afterCancel);

    await expectAnchorError(await cancelInvoiceIx(merchantA, merchantAPda, inv.invoice), "InvoiceNotPending");
  });

  it("j: only the oracle authority updates prices; zero rejected; update moves updated_at", async () => {
    const readOracle = async () => decodeOracle((await conn.getAccountInfo(oraclePda(), "confirmed"))!.data);
    await expectAnchorError(await updatePricesIx(stranger, SOL_USD, BTC_USD), "Unauthorized");
    await expectAnchorError(await updatePricesIx(admin, 0n, BTC_USD), "InvalidPrice");

    const before = await readOracle();
    await new Promise((r) => setTimeout(r, 2000));
    const u = await updatePricesIx(admin, SOL_USD, BTC_USD);
    await send(u.ixs, u.signers);
    const after = await readOracle();
    expect(after.updatedAt.toNumber()).to.be.greaterThan(before.updatedAt.toNumber());
    expect(after.solUsd.toString()).to.equal(SOL_USD.toString());
    expect(after.btcUsd.toString()).to.equal(BTC_USD.toString());
  });

  it("k: direct swap to a token account of another mint fails InvalidMint", async () => {
    const other = createMintIxs(admin, admin.publicKey, await conn.getMinimumBalanceForRentExemption(MINT_SIZE));
    await send(other.ixs, other.signers);
    const dest = createAtaIx(stranger, stranger.publicKey, other.mint);
    await send(dest.ixs, dest.signers);

    const before = await snapshot();
    await expectAnchorError(await swapIx(stranger, mint, dest.ata, 1000n, U64_MAX), "InvalidMint");
    expect(await snapshot()).to.deep.equal(before);
    expect(await tokenAmount(dest.ata)).to.equal(0n);
  });
});
