// Clock-dependent cases on LiteSVM (design §9.1): invoice expiry at exactly
// created_at + 900 and oracle staleness. litesvm 1.6.2 speaks @solana/kit
// types, so the send adapter converts the web3.js Transaction with
// getTransactionDecoder() (design-review finding 2).
import * as path from "path";
import { Keypair, LAMPORTS_PER_SOL, PublicKey, Transaction, TransactionInstruction } from "@solana/web3.js";
import { MINT_SIZE } from "@solana/spl-token";
import { address, getTransactionDecoder, lamports } from "@solana/kit";
import { FailedTransactionMetadata, LiteSVM } from "litesvm";
import { expect } from "chai";
import {
  Built,
  MOCK_SWAP_ID,
  PAYMENT_ID,
  U64_MAX,
  anchorErrorCode,
  createInvoiceIxs,
  createMintIxs,
  decodeInvoice,
  initOracleIx,
  initPoolIx,
  maybeCaptureFixture,
  mintToIx,
  payInvoiceIxs,
  poolPda,
  registerMerchantIx,
  statusOf,
  updatePricesIx,
  vaultPda,
} from "./helpers";

const SOL_USD = 150n * 10n ** 8n;
const BTC_USD = 90_000n * 10n ** 8n;
const AMOUNTS = { myrSen: 2000n, usdCents: 455n, btcAmount: 5056n };
const ROOT = path.resolve(__dirname, "..");

describe("bantai clock cases (LiteSVM)", () => {
  const svm = new LiteSVM();
  const admin = Keypair.generate();
  const merchant = Keypair.generate();
  const buyer = Keypair.generate();
  let mint: PublicKey;

  const toAddr = (pk: PublicKey) => address(pk.toBase58());

  type TxError = Error & { logs: string[] };

  function send(ixs: TransactionInstruction[], signers: Keypair[]) {
    const unique = signers.filter((s, i) => signers.findIndex((t) => t.publicKey.equals(s.publicKey)) === i);
    // A fresh blockhash per send keeps byte-identical transactions from being
    // rejected as already processed.
    svm.expireBlockhash();
    const tx = new Transaction().add(...ixs);
    tx.feePayer = unique[0].publicKey;
    tx.recentBlockhash = svm.latestBlockhash();
    tx.sign(...unique);
    const r = svm.sendTransaction(getTransactionDecoder().decode(tx.serialize()));
    if (r instanceof FailedTransactionMetadata) {
      throw Object.assign(new Error(`tx failed: ${r.toString()}`), { logs: r.meta().logs() }) as TxError;
    }
    return r;
  }
  const sendBuilt = (b: Built) => send(b.ixs, b.signers);

  function expectFail(b: Built, code: string): string[] {
    try {
      sendBuilt(b);
    } catch (e) {
      const logs = (e as TxError).logs ?? [];
      expect(anchorErrorCode(logs), logs.join("\n")).to.equal(code);
      return logs;
    }
    throw new Error("transaction unexpectedly succeeded");
  }

  function now(): bigint {
    return svm.getClock().unixTimestamp;
  }
  function warpTo(t: bigint) {
    const clock = svm.getClock();
    clock.unixTimestamp = t;
    svm.setClock(clock);
  }
  function invoiceOf(pk: PublicKey) {
    const acc = svm.getAccount(toAddr(pk));
    if (!acc.exists) throw new Error(`invoice ${pk.toBase58()} missing`);
    return decodeInvoice(acc.data);
  }

  async function freshInvoice() {
    const b = await createInvoiceIxs(merchant, AMOUNTS);
    sendBuilt(b);
    return { ...b, data: invoiceOf(b.invoice) };
  }
  const pay = (inv: { invoice: PublicKey; reference: PublicKey }) =>
    payInvoiceIxs(buyer, {
      invoice: inv.invoice,
      reference: inv.reference,
      merchantOwner: merchant.publicKey,
      mint,
      maxLamportsIn: U64_MAX,
    });

  before(async () => {
    svm.addProgramFromFile(toAddr(PAYMENT_ID), path.join(ROOT, "target/deploy/payment_program.so"));
    svm.addProgramFromFile(toAddr(MOCK_SWAP_ID), path.join(ROOT, "target/deploy/mock_swap.so"));
    for (const kp of [admin, merchant, buyer]) {
      svm.airdrop(toAddr(kp.publicKey), lamports(BigInt(100 * LAMPORTS_PER_SOL)));
    }
    warpTo(BigInt(Math.floor(Date.now() / 1000)));

    const m = createMintIxs(admin, admin.publicKey, Number(svm.minimumBalanceForRentExemption(BigInt(MINT_SIZE))));
    send(m.ixs, m.signers);
    mint = m.mint;
    sendBuilt(await initOracleIx(admin, SOL_USD, BTC_USD, -8, 3600));
    sendBuilt(await initPoolIx(admin, mint));
    sendBuilt(mintToIx(mint, vaultPda(poolPda(mint)), admin, 100_000_000n));
    sendBuilt(await registerMerchantIx(merchant, mint, 200));
  });

  it("pays at created_at + 899", async () => {
    sendBuilt(await updatePricesIx(admin, SOL_USD, BTC_USD));
    const inv = await freshInvoice();
    warpTo(BigInt(inv.data.createdAt.toString()) + 899n);
    sendBuilt(await pay(inv));
    expect(statusOf(invoiceOf(inv.invoice))).to.equal("paid");
  });

  it("rejects a fresh invoice at created_at + 900 with InvoiceExpired; stays Pending", async () => {
    sendBuilt(await updatePricesIx(admin, SOL_USD, BTC_USD));
    const inv = await freshInvoice();
    expect(BigInt(inv.data.expiresAt.toString()) - BigInt(inv.data.createdAt.toString())).to.equal(900n);
    warpTo(BigInt(inv.data.createdAt.toString()) + 900n);
    const logs = expectFail(await pay(inv), "InvoiceExpired");
    maybeCaptureFixture("invoice-expired", "InvoiceExpired", PAYMENT_ID, logs);
    expect(statusOf(invoiceOf(inv.invoice))).to.equal("pending");
  });

  it("rejects a swap when the oracle is older than max_age (updated_at + 3601) with StaleOracle", async () => {
    sendBuilt(await updatePricesIx(admin, SOL_USD, BTC_USD));
    const updatedAt = now();
    // Create the invoice late enough that it is still unexpired at updated_at + 3601.
    warpTo(updatedAt + 3000n);
    const inv = await freshInvoice();
    warpTo(updatedAt + 3601n);
    const logs = expectFail(await pay(inv), "StaleOracle");
    maybeCaptureFixture("stale-oracle", "StaleOracle", MOCK_SWAP_ID, logs);
    expect(statusOf(invoiceOf(inv.invoice))).to.equal("pending");
  });
});
