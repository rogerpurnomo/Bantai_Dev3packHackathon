// Scripted end-to-end check against a running backend (design §11).
// Works for any cluster: the backend's /health says which one, so the same
// script runs against a local validator or devnet.
//
// Env:
//   API_URL           backend base URL (default http://localhost:4000)
//   MERCHANT_KEYPAIR  path to the merchant keypair JSON (needs SOL for fees + rent)
//   BUYER_KEYPAIR     path to the buyer keypair JSON (needs SOL to pay)
//   RPC_URL           optional; for reading the merchant's token balance
//                     (default: http://127.0.0.1:8899 on localnet, devnet public RPC on devnet)
//   PUBLIC_BASE_URL   optional; the backend's PUBLIC_BASE_URL (default API_URL), for the solanaPayUrl check
//   ADMIN_TOKEN       optional; enables step 11 (admin price sync)
//
// Keypairs are used only to sign locally. Secret keys are never printed.
import { Connection, Keypair, PublicKey, Transaction } from "@solana/web3.js";
import { ASSOCIATED_TOKEN_PROGRAM_ID, getAssociatedTokenAddressSync } from "@solana/spl-token";
import { expandHome } from "./lib/env";
import { loadKeypair } from "./lib/keypair";

type Row = { step: string; ok: boolean | "skip"; detail: string };
const rows: Row[] = [];
const links: string[] = [];

const API = (process.env.API_URL?.trim() || "http://localhost:4000").replace(/\/+$/, "");
const PUBLIC_BASE = (process.env.PUBLIC_BASE_URL?.trim() || API).replace(/\/+$/, "");

class StepFail extends Error {}
function check(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new StepFail(msg);
}

type ApiRes = { status: number; body: any; headers: Headers };
async function api(path: string, init: { method?: string; body?: unknown; headers?: Record<string, string> } = {}): Promise<ApiRes> {
  const res = await fetch(`${API}${path}`, {
    method: init.method ?? "GET",
    headers: { ...(init.body !== undefined ? { "Content-Type": "application/json" } : {}), ...init.headers },
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    signal: AbortSignal.timeout(70_000),
  });
  const text = await res.text();
  let body: any = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }
  return { status: res.status, body, headers: res.headers };
}

async function step(name: string, fn: () => Promise<string | void>): Promise<boolean> {
  try {
    const detail = (await fn()) ?? "";
    rows.push({ step: name, ok: true, detail });
    return true;
  } catch (e) {
    rows.push({ step: name, ok: false, detail: (e as Error).message });
    return false;
  }
}

/** Signs a base64 backend transaction locally and relays it through POST /tx/submit. */
async function signAndSubmit(b64: string, signer: Keypair): Promise<ApiRes> {
  const tx = Transaction.from(Buffer.from(b64, "base64"));
  tx.partialSign(signer);
  return api("/tx/submit", { method: "POST", body: { transaction: tx.serialize().toString("base64") } });
}

async function tokenBalance(conn: Connection, ata: PublicKey): Promise<bigint> {
  const info = await conn.getAccountInfo(ata, "confirmed");
  if (!info) return 0n;
  const bal = await conn.getTokenAccountBalance(ata, "confirmed");
  return BigInt(bal.value.amount);
}

async function main(): Promise<number> {
  const merchantPath = process.env.MERCHANT_KEYPAIR;
  const buyerPath = process.env.BUYER_KEYPAIR;
  if (!merchantPath || !buyerPath) {
    console.error("smoke: set MERCHANT_KEYPAIR and BUYER_KEYPAIR to keypair file paths");
    return 1;
  }
  const merchant = loadKeypair(expandHome(merchantPath));
  const buyer = loadKeypair(expandHome(buyerPath));
  console.log(`API ${API}`);
  console.log(`merchant ${merchant.publicKey.toBase58()}  buyer ${buyer.publicKey.toBase58()}`);

  let cluster = "devnet";
  let btcMint: PublicKey | null = null;
  let paymentId: PublicKey | null = null;
  const explorer = (kind: "tx" | "address", id: string) =>
    `https://explorer.solana.com/${kind}/${id}?cluster=` +
    (cluster === "devnet" ? "devnet" : `custom&customUrl=${encodeURIComponent(rpcUrl())}`);
  const rpcUrl = () =>
    process.env.RPC_URL?.trim() || (cluster === "localnet" ? "http://127.0.0.1:8899" : "https://api.devnet.solana.com");

  // 1
  const healthy = await step("1 /health ok", async () => {
    const r = await api("/health");
    check(r.status === 200 && r.body?.ok === true, `status ${r.status}`);
    cluster = r.body.cluster;
    btcMint = new PublicKey(r.body.btcMint);
    paymentId = new PublicKey(r.body.programIds.payment);
    return `cluster ${cluster}, rpcReachable ${r.body.rpcReachable}, priceSync ${r.body.priceSync}`;
  });
  if (!healthy) return report();
  const conn = new Connection(rpcUrl(), "confirmed");

  // 2
  await step("2 /prices positive", async () => {
    const r = await api("/prices");
    check(r.status === 200, `status ${r.status}`);
    check(Number(r.body.solUsd) > 0 && Number(r.body.btcUsd) > 0, "non-positive price");
    return `SOL ${r.body.solUsd} BTC ${r.body.btcUsd} (${r.body.sources?.solUsd})`;
  });

  // 3
  await step("3 /quote?myr=20 -> 2000 / 455", async () => {
    const r = await api("/quote?myr=20");
    check(r.status === 200, `status ${r.status}`);
    check(r.body.myrSen === 2000 && r.body.usdCents === 455, `got ${r.body.myrSen}/${r.body.usdCents}`);
    return `btc ${r.body.btc.display}, sol ~${r.body.sol.display}`;
  });

  // 4
  const registered = await step("4 register merchant (or 409) + GET bps 200", async () => {
    const r = await api("/merchants/register-tx", { method: "POST", body: { merchant: merchant.publicKey.toBase58() } });
    let note = "already registered (409)";
    if (r.status === 200) {
      const s = await signAndSubmit(r.body.transaction, merchant);
      check(s.status === 200, `submit ${s.status} ${JSON.stringify(s.body?.error)}`);
      links.push(`register: ${explorer("tx", s.body.signature)}`);
      note = `registered (${s.body.signature.slice(0, 8)}…)`;
    } else {
      check(r.status === 409, `register-tx ${r.status} ${JSON.stringify(r.body?.error)}`);
    }
    const g = await api(`/merchants/${merchant.publicKey.toBase58()}`);
    check(g.status === 200 && g.body.defaultSlippageBps === 200, `GET merchant ${g.status}`);
    return note;
  });
  if (!registered) return report();

  // 5
  let invoicePda = "";
  let btcAmount = 0n;
  let reference = "";
  const created = await step("5 create-tx RM 20 -> Pending, listed first, solanaPayUrl", async () => {
    const r = await api("/invoices/create-tx", { method: "POST", body: { merchant: merchant.publicKey.toBase58(), myrAmount: "20" } });
    check(r.status === 200, `create-tx ${r.status} ${JSON.stringify(r.body?.error)}`);
    invoicePda = r.body.invoicePda;
    reference = r.body.reference;
    const s = await signAndSubmit(r.body.transaction, merchant);
    check(s.status === 200, `submit ${s.status} ${JSON.stringify(s.body?.error)}`);
    links.push(`create_invoice: ${explorer("tx", s.body.signature)}`);
    const inv = await api(`/invoices/${invoicePda}`);
    check(inv.status === 200 && inv.body.status === "Pending", `invoice ${inv.status} ${inv.body?.status}`);
    check(inv.body.btcAmount === r.body.quote.btc.baseUnits, "btcAmount != quote");
    btcAmount = BigInt(inv.body.btcAmount);
    const list = await api(`/invoices?merchant=${merchant.publicKey.toBase58()}`);
    check(list.status === 200 && list.body.invoices[0]?.pda === invoicePda, "not first in list");
    const expected = "solana:" + encodeURIComponent(`${PUBLIC_BASE}/pay/${invoicePda}`);
    check(inv.body.solanaPayUrl === expected, `solanaPayUrl ${inv.body.solanaPayUrl}`);
    links.push(`invoice: ${explorer("address", invoicePda)}`);
    return `${invoicePda} btc ${btcAmount}`;
  });
  if (!created) return report();

  // 6
  await step("6 GET + OPTIONS /pay/:pda", async () => {
    const g = await api(`/pay/${invoicePda}`);
    check(g.status === 200 && g.body.label === "Bantai" && typeof g.body.icon === "string", `GET ${g.status}`);
    const o = await fetch(`${API}/pay/${invoicePda}`, {
      method: "OPTIONS",
      headers: { Origin: "https://wallet.example", "Access-Control-Request-Method": "POST" },
    });
    check(o.headers.get("access-control-allow-origin") === "*", "OPTIONS has no ACAO *");
    return `label ${g.body.label}, ACAO *`;
  });

  // 7 + 8
  const ata = getAssociatedTokenAddressSync(btcMint!, merchant.publicKey);
  const before = await tokenBalance(conn, ata).catch(() => 0n);
  const paid = await step("7 POST /pay as buyer -> tx shape -> sign + submit", async () => {
    const r = await api(`/pay/${invoicePda}`, { method: "POST", body: { account: buyer.publicKey.toBase58() } });
    check(r.status === 200, `POST /pay ${r.status} ${JSON.stringify(r.body?.error)}`);
    const tx = Transaction.from(Buffer.from(r.body.transaction, "base64"));
    check(tx.feePayer?.equals(buyer.publicKey), "fee payer is not the buyer");
    check(tx.instructions.length === 2, `expected 2 instructions, got ${tx.instructions.length}`);
    check(tx.instructions[0].programId.equals(ASSOCIATED_TOKEN_PROGRAM_ID), "first ix is not the ATA program");
    check(tx.instructions[1].programId.equals(paymentId!), "second ix is not pay_invoice");
    check(
      tx.instructions[1].keys.some((k) => k.pubkey.toBase58() === reference && !k.isSigner),
      "reference key missing",
    );
    const s = await signAndSubmit(r.body.transaction, buyer);
    check(s.status === 200, `submit ${s.status} ${JSON.stringify(s.body?.error)}`);
    links.push(`pay_invoice: ${explorer("tx", s.body.signature)}`);
    return r.body.message;
  });
  if (paid) {
    await step("8 merchant test-BTC delta == btcAmount, status Paid", async () => {
      const after = await tokenBalance(conn, ata);
      check(after - before === btcAmount, `delta ${after - before} != ${btcAmount}`);
      const inv = await api(`/invoices/${invoicePda}`);
      check(inv.body.status === "Paid", `status ${inv.body.status}`);
      return `+${after - before} base units (${before} -> ${after})`;
    });
    // 9
    await step("9 POST /pay again -> 409", async () => {
      const r = await api(`/pay/${invoicePda}`, { method: "POST", body: { account: buyer.publicKey.toBase58() } });
      check(r.status === 409, `status ${r.status}`);
      return r.body.error.code;
    });
  }

  // 10
  await step("10 cancel: buyer-signed -> 400 Unauthorized; owner -> Cancelled", async () => {
    const r = await api("/invoices/create-tx", { method: "POST", body: { merchant: merchant.publicKey.toBase58(), myrAmount: "5.50" } });
    check(r.status === 200, `create-tx ${r.status}`);
    const s = await signAndSubmit(r.body.transaction, merchant);
    check(s.status === 200, `submit ${s.status}`);
    const pda = r.body.invoicePda;
    const bad = await api(`/invoices/${pda}/cancel-tx`, { method: "POST", body: { merchant: buyer.publicKey.toBase58() } });
    check(bad.status === 200, `cancel-tx (buyer) ${bad.status}`);
    const badSubmit = await signAndSubmit(bad.body.transaction, buyer);
    check(badSubmit.status === 400 && badSubmit.body.error.code === "Unauthorized", `buyer cancel ${badSubmit.status} ${badSubmit.body?.error?.code}`);
    const good = await api(`/invoices/${pda}/cancel-tx`, { method: "POST", body: { merchant: merchant.publicKey.toBase58() } });
    check(good.status === 200, `cancel-tx (owner) ${good.status}`);
    const goodSubmit = await signAndSubmit(good.body.transaction, merchant);
    check(goodSubmit.status === 200, `owner cancel ${goodSubmit.status} ${goodSubmit.body?.error?.code}`);
    const inv = await api(`/invoices/${pda}`);
    check(inv.body.status === "Cancelled", `status ${inv.body.status}`);
    links.push(`cancel_invoice: ${explorer("tx", goodSubmit.body.signature)}`);
    return `${pda} Cancelled`;
  });

  // 11
  const token = process.env.ADMIN_TOKEN?.trim();
  if (!token) {
    rows.push({ step: "11 admin price sync", ok: "skip", detail: "ADMIN_TOKEN not set" });
  } else {
    await step("11 admin price sync", async () => {
      const r = await api("/admin/sync-prices", { method: "POST", headers: { Authorization: `Bearer ${token}` } });
      check(r.status === 200, `status ${r.status} ${JSON.stringify(r.body?.error)}`);
      check(["coingecko", "pyth-hermes", "fallback-last-value"].includes(r.body.source), `source ${r.body.source}`);
      return `source ${r.body.source}${r.body.warning ? ` (warning: ${r.body.warning})` : ""}`;
    });
  }
  return report();
}

function report(): number {
  console.log("\nstep | result | detail");
  for (const r of rows) console.log(`${r.step} | ${r.ok === "skip" ? "SKIP" : r.ok ? "PASS" : "FAIL"} | ${r.detail}`);
  if (links.length) {
    console.log("\nExplorer:");
    for (const l of links) console.log(`  ${l}`);
  }
  const failed = rows.filter((r) => r.ok === false).length;
  console.log(`\n${failed === 0 ? "ALL PASS" : `${failed} FAILED`}`);
  return failed === 0 ? 0 : 1;
}

main().then(
  (code) => process.exit(code),
  (e) => {
    console.error(`smoke: ${(e as Error).message}`);
    process.exit(1);
  },
);
