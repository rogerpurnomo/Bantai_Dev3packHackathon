import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { Keypair, PublicKey, SystemProgram, Transaction } from "@solana/web3.js";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import { createApp } from "../src/app";
import { setLogSink } from "../src/log";
import { merchantPda } from "../src/chain/pdas";
import { solanaPayUrl } from "../src/solanaPay";
import { ATA_RENT_SUFFIX } from "../src/routes/pay";
import { MOCK_SWAP_ID, NOW, PAYMENT_ID, invoiceBytes, makeDeps, programs, putInvoice, putMerchant } from "./fakes";

beforeAll(() => setLogSink(() => undefined));
afterAll(() => setLogSink());

const pk = () => Keypair.generate().publicKey.toBase58();
const LISTED = "http://localhost:3000";
const EVIL = "https://evil.example";

describe("CORS", () => {
  const app = createApp(makeDeps());
  it("OPTIONS /pay/X -> ACAO *", async () => {
    const res = await request(app).options(`/pay/${pk()}`).set("Origin", EVIL).set("Access-Control-Request-Method", "POST");
    expect(res.headers["access-control-allow-origin"]).toBe("*");
  });
  it("POST /pay/X from an unlisted origin still gets ACAO *", async () => {
    const res = await request(app).post(`/pay/${pk()}`).set("Origin", EVIL).send({});
    expect(res.headers["access-control-allow-origin"]).toBe("*");
  });
  it("unlisted origin on /quote -> no ACAO; listed -> that origin", async () => {
    const bad = await request(app).get("/quote?myr=20").set("Origin", EVIL);
    expect(bad.headers["access-control-allow-origin"]).toBeUndefined();
    const good = await request(app).get("/quote?myr=20").set("Origin", LISTED);
    expect(good.headers["access-control-allow-origin"]).toBe(LISTED);
  });
});

describe("GET /pay/:pda", () => {
  it("any valid pubkey -> 200 {label, icon} with no chain call", async () => {
    const d = makeDeps();
    const res = await request(createApp(d)).get(`/pay/${pk()}`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ label: "Bantai", icon: "http://localhost:4000/static/icon.svg" });
    expect(d.chain.calls).toEqual([]);
  });
  it("invalid key -> 400", async () => {
    const res = await request(createApp(makeDeps())).get("/pay/not-a-key");
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("InvalidPubkey");
  });
});

describe("body handling", () => {
  const app = createApp(makeDeps());
  it("malformed JSON -> 400 InvalidJson", async () => {
    const res = await request(app).post("/tx/submit").set("Content-Type", "application/json").send("{bad");
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("InvalidJson");
  });
  it("17 kB body -> 400 PayloadTooLarge", async () => {
    const res = await request(app).post("/tx/submit").set("Content-Type", "application/json").send(JSON.stringify({ x: "a".repeat(17 * 1024) }));
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("PayloadTooLarge");
  });
  it("POST /pay/X with no Content-Type -> 400 InvalidPubkey, not 500", async () => {
    const res = await request(app).post(`/pay/${pk()}`);
    expect(res.status).toBe(400);
    expect(res.body.error).toEqual({ code: "InvalidPubkey", message: "account is required" });
  });
  it("off-curve account (a PDA) -> 400 InvalidPubkey", async () => {
    const pda = merchantPda(PAYMENT_ID, Keypair.generate().publicKey).toBase58();
    const res = await request(app).post(`/pay/${pk()}`).send({ account: pda });
    expect(res.status).toBe(400);
    expect(res.body.error.message).toBe("account must be a wallet address");
  });
  it("unknown route -> 404 NotFound", async () => {
    const res = await request(app).get("/nope");
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("NotFound");
  });
});

describe("/quote and /prices", () => {
  const d = makeDeps();
  const app = createApp(d);
  it("RM 20 -> 2000 / 455 / bps 200", async () => {
    const res = await request(app).get("/quote?myr=20");
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      myr: "20.00",
      myrSen: 2000,
      usd: "4.55",
      usdCents: 455,
      btc: { baseUnits: "5056", display: "0.00005056" },
      sol: { lamportsEstimate: "30336000", display: "0.030336", maxLamports: "30942720" },
      slippageBps: 200,
    });
  });
  it.each(["abc", "0", "-1", "20.001", "10000.01"])("myr=%s -> 400 InvalidAmount", async (v) => {
    const res = await request(app).get(`/quote?myr=${encodeURIComponent(v)}`);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("InvalidAmount");
  });
  it("missing and repeated myr -> 400 InvalidAmount", async () => {
    expect((await request(app).get("/quote")).body.error.code).toBe("InvalidAmount");
    const res = await request(app).get("/quote?myr=1&myr=2");
    expect(res.status).toBe(400);
    expect(res.body.error).toEqual({ code: "InvalidAmount", message: "myr must be a single value" });
  });
  it("/prices labels the source honestly", async () => {
    const res = await request(app).get("/prices");
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ solUsd: "150.00", btcUsd: "90000.00", usdMyr: "4.4", source: "oracle-unsynced" });
    expect(res.body.sources.usdMyr).toContain("fixed demo rate");
    expect(res.body.sources.solUsd).toContain("price sync is disabled");
  });
});

describe("/health", () => {
  it("is 200 even when RPC is down", async () => {
    const d = makeDeps();
    d.chain.slotFails = true;
    const res = await request(createApp(d)).get("/health");
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ ok: true, cluster: "localnet", rpcReachable: false, oracleAgeSecs: null, priceSync: "disabled" });
    expect(res.body.programIds).toEqual({ payment: PAYMENT_ID.toBase58(), mockSwap: MOCK_SWAP_ID.toBase58() });
  });
});

describe("admin order", () => {
  const TOKEN = "a".repeat(32);
  it("ADMIN_TOKEN unset -> 503 AdminDisabled even without a header", async () => {
    const res = await request(createApp(makeDeps())).post("/admin/sync-prices");
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe("AdminDisabled");
  });
  it("missing or wrong token -> 401", async () => {
    const app = createApp(makeDeps({ config: { adminToken: TOKEN }, syncStatus: "enabled" }));
    expect((await request(app).post("/admin/sync-prices")).status).toBe(401);
    expect((await request(app).post("/admin/sync-prices").set("Authorization", "Bearer wrong")).status).toBe(401);
    expect((await request(app).post("/admin/sync-prices").set("Authorization", TOKEN)).status).toBe(401);
  });
  it("correct token, sync disabled -> 503 PriceSyncDisabled", async () => {
    const app = createApp(makeDeps({ config: { adminToken: TOKEN }, syncStatus: "disabled" }));
    const res = await request(app).post("/admin/sync-prices").set("Authorization", `Bearer ${TOKEN}`);
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe("PriceSyncDisabled");
  });
  it("correct token, sync enabled -> 200 from syncOnce", async () => {
    const d = makeDeps({ config: { adminToken: TOKEN }, syncStatus: "enabled" });
    const res = await request(createApp(d)).post("/admin/sync-prices").set("Authorization", `Bearer ${TOKEN}`);
    expect(res.status).toBe(200);
    expect(res.body.source).toBe("coingecko");
    expect(d.priceSync.syncCalls).toBe(1);
  });
});

describe("invoices and /pay against the fake chain", () => {
  it("GET /invoices/:pda returns the view with solanaPayUrl", async () => {
    const d = makeDeps();
    const owner = Keypair.generate().publicKey;
    const m = await putMerchant(d, owner);
    const { pda } = await putInvoice(d, m);
    const res = await request(createApp(d)).get(`/invoices/${pda.toBase58()}`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      pda: pda.toBase58(),
      merchant: m.toBase58(),
      merchantOwner: owner.toBase58(),
      myrSen: 2000,
      btcAmount: "5056",
      status: "Pending",
      solanaPayUrl: solanaPayUrl("http://localhost:4000", pda.toBase58()),
      estimatedSol: { lamports: "30336000", display: "0.030336" },
    });
  });

  it("Expired is derived from the server clock; Paid -> 409 and Expired -> 410 on /pay", async () => {
    const d = makeDeps();
    const m = await putMerchant(d, Keypair.generate().publicKey);
    const { BN } = await import("@anchor-lang/core");
    const expired = await putInvoice(d, m, { expiresAt: new BN(NOW) });
    const paid = await putInvoice(d, m, { status: { paid: {} } });
    const app = createApp(d);
    expect((await request(app).get(`/invoices/${expired.pda.toBase58()}`)).body.status).toBe("Expired");
    const buyer = pk();
    const r410 = await request(app).post(`/pay/${expired.pda.toBase58()}`).send({ account: buyer });
    expect(r410.status).toBe(410);
    expect(r410.body.error.code).toBe("InvoiceExpired");
    const r409 = await request(app).post(`/pay/${paid.pda.toBase58()}`).send({ account: buyer });
    expect(r409.status).toBe(409);
    expect(r409.body.error.code).toBe("InvoiceNotPending");
  });

  it("POST /pay builds [ATA idempotent, pay_invoice] with buyer as fee payer; DR-5 rent suffix", async () => {
    const d = makeDeps();
    const owner = Keypair.generate().publicKey;
    const m = await putMerchant(d, owner);
    const { pda, reference } = await putInvoice(d, m);
    const buyer = Keypair.generate().publicKey;
    const app = createApp(d);
    const res = await request(app).post(`/pay/${pda.toBase58()}`).send({ account: buyer.toBase58() });
    expect(res.status).toBe(200);
    expect(res.body.message).toBe(`Pay RM 20.00 to Bantai merchant (≈0.0303 SOL → test BTC)${ATA_RENT_SUFFIX}`);
    expect(res.body.message.endsWith(" + ~0.002 SOL one-time token account rent")).toBe(true);
    const tx = Transaction.from(Buffer.from(res.body.transaction, "base64"));
    expect(tx.feePayer?.equals(buyer)).toBe(true);
    expect(tx.instructions).toHaveLength(2);
    const ata = getAssociatedTokenAddressSync(d.deployments.btcMint, owner);
    expect(tx.instructions[0].keys[1].pubkey.equals(ata)).toBe(true);
    expect(tx.instructions[1].programId.equals(PAYMENT_ID)).toBe(true);
    expect(tx.instructions[1].keys.some((k) => k.pubkey.equals(reference) && !k.isSigner && !k.isWritable)).toBe(true);

    // ATA exists -> no suffix.
    d.chain.set(ata, new PublicKey("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"), Buffer.alloc(165));
    const res2 = await request(app).post(`/pay/${pda.toBase58()}`).send({ account: buyer.toBase58() });
    expect(res2.body.message).toBe("Pay RM 20.00 to Bantai merchant (≈0.0303 SOL → test BTC)");
  });

  describe("DR-1: non-invoice accounts are 404 InvoiceNotFound", () => {
    it("(a) foreign owner with the Invoice discriminator and valid invoice bytes", async () => {
      const d = makeDeps();
      const m = await putMerchant(d, Keypair.generate().publicKey);
      const fake = Keypair.generate().publicKey;
      d.chain.set(fake, Keypair.generate().publicKey, await invoiceBytes(m));
      const app = createApp(d);
      for (const res of [
        await request(app).get(`/invoices/${fake.toBase58()}`),
        await request(app).post(`/pay/${fake.toBase58()}`).send({ account: pk() }),
        await request(app).post(`/invoices/${fake.toBase58()}/cancel-tx`).send({ merchant: pk() }),
      ]) {
        expect(res.status).toBe(404);
        expect(res.body.error.code).toBe("InvoiceNotFound");
      }
    });

    it("(b) the oracle account (owned by mock-swap)", async () => {
      const d = makeDeps();
      const { BN } = await import("@anchor-lang/core");
      const bytes = await programs.mockSwap.coder.accounts.encode("oracle", {
        authority: Keypair.generate().publicKey,
        solUsd: new BN(1),
        btcUsd: new BN(1),
        expo: -8,
        updatedAt: new BN(NOW),
        maxAgeSecs: new BN(3600),
        bump: 255,
      });
      d.chain.set(d.deployments.oracle, MOCK_SWAP_ID, bytes);
      const app = createApp(d);
      const get = await request(app).get(`/invoices/${d.deployments.oracle.toBase58()}`);
      const post = await request(app).post(`/pay/${d.deployments.oracle.toBase58()}`).send({ account: pk() });
      for (const res of [get, post]) {
        expect(res.status).toBe(404);
        expect(res.body.error.code).toBe("InvoiceNotFound");
      }
    });

    it("a Merchant account owned by payment-program is not an invoice either", async () => {
      const d = makeDeps();
      const m = await putMerchant(d, Keypair.generate().publicKey);
      const res = await request(createApp(d)).get(`/invoices/${m.toBase58()}`);
      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe("InvoiceNotFound");
    });
  });

  it("GET /invoices?merchant= lists newest first", async () => {
    const d = makeDeps();
    const owner = Keypair.generate().publicKey;
    const m = await putMerchant(d, owner);
    const { BN } = await import("@anchor-lang/core");
    const older = await putInvoice(d, m, { createdAt: new BN(NOW - 500) });
    const newer = await putInvoice(d, m, { createdAt: new BN(NOW - 5) });
    const res = await request(createApp(d)).get(`/invoices?merchant=${owner.toBase58()}`);
    expect(res.status).toBe(200);
    expect(res.body.invoices.map((i: { pda: string }) => i.pda)).toEqual([newer.pda.toBase58(), older.pda.toBase58()]);
  });

  it("merchants: register-tx 409 when registered, GET 404 when not", async () => {
    const d = makeDeps();
    const owner = Keypair.generate().publicKey;
    const app = createApp(d);
    expect((await request(app).get(`/merchants/${owner.toBase58()}`)).status).toBe(404);
    const reg = await request(app).post("/merchants/register-tx").send({ merchant: owner.toBase58() });
    expect(reg.status).toBe(200);
    expect(Transaction.from(Buffer.from(reg.body.transaction, "base64")).feePayer?.equals(owner)).toBe(true);
    await putMerchant(d, owner);
    const again = await request(app).post("/merchants/register-tx").send({ merchant: owner.toBase58() });
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe("MerchantAlreadyRegistered");
    const got = await request(app).get(`/merchants/${owner.toBase58()}`);
    expect(got.body).toMatchObject({ owner: owner.toBase58(), defaultSlippageBps: 200 });
  });

  it("create-tx quotes with the merchant's bps and returns the invoice PDA", async () => {
    const d = makeDeps();
    const owner = Keypair.generate().publicKey;
    await putMerchant(d, owner, 300);
    const res = await request(createApp(d)).post("/invoices/create-tx").send({ merchant: owner.toBase58(), myrAmount: "20" });
    expect(res.status).toBe(200);
    expect(res.body.quote).toMatchObject({ myrSen: 2000, usdCents: 455, slippageBps: 300 });
    expect(typeof res.body.invoicePda).toBe("string");
  });

  it("cancel-tx uses invoice.merchant and the body wallet as owner", async () => {
    const d = makeDeps();
    const m = await putMerchant(d, Keypair.generate().publicKey);
    const { pda } = await putInvoice(d, m);
    const stranger = Keypair.generate().publicKey;
    const res = await request(createApp(d)).post(`/invoices/${pda.toBase58()}/cancel-tx`).send({ merchant: stranger.toBase58() });
    expect(res.status).toBe(200);
    const tx = Transaction.from(Buffer.from(res.body.transaction, "base64"));
    expect(tx.feePayer?.equals(stranger)).toBe(true);
    const keys = tx.instructions[0].keys.map((k) => k.pubkey.toBase58());
    expect(keys).toEqual([stranger.toBase58(), m.toBase58(), pda.toBase58()]);
  });
});

describe("POST /tx/submit", () => {
  it("unsigned -> 400 MissingSignature; non-payment program -> 400 UnsupportedTransaction", async () => {
    const d = makeDeps();
    const app = createApp(d);
    const payer = Keypair.generate();
    const tx = new Transaction({ feePayer: payer.publicKey, blockhash: "11111111111111111111111111111111", lastValidBlockHeight: 1 }).add(
      SystemProgram.transfer({ fromPubkey: payer.publicKey, toPubkey: payer.publicKey, lamports: 1 }),
    );
    const unsigned = tx.serialize({ requireAllSignatures: false }).toString("base64");
    expect((await request(app).post("/tx/submit").send({ transaction: unsigned })).body.error.code).toBe("MissingSignature");
    tx.sign(payer);
    const res = await request(app).post("/tx/submit").send({ transaction: tx.serialize().toString("base64") });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("UnsupportedTransaction");
    expect(d.chain.sent).toHaveLength(0);
  });

  it("500s carry no stack", async () => {
    const d = makeDeps();
    d.oracle.get = async () => {
      throw new Error("boom with internals");
    };
    const res = await request(createApp(d)).get("/quote?myr=20");
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: { code: "InternalError", message: "Unexpected server error" } });
  });
});
