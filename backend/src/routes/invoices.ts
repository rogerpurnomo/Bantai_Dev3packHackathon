import { Router } from "express";
import { Keypair, PublicKey } from "@solana/web3.js";
import type { AppDeps, Body } from "../deps";
import { conflict, gone, notFound } from "../errors";
import { merchantPda } from "../chain/pdas";
import type { OracleSnapshot } from "../chain/oracle";
import { type InvoiceRecord, fetchInvoiceRaw, fetchMerchant, listInvoices } from "../chain/reads";
import { buildCancelTx, buildCreateInvoiceTx } from "../chain/txBuilder";
import { btcDisplay, computeQuote, quoteView, solDisplay, solForBtc } from "../quote";
import { solanaPayUrl } from "../solanaPay";
import { parseMyr, parsePubkey, parseWallet } from "../validate";

/** "Expired" is display-only: Pending with nowSecs >= expiresAt (server clock). */
export function displayStatus(inv: InvoiceRecord, nowSecs: number): string {
  return inv.status === "Pending" && nowSecs >= inv.expiresAt ? "Expired" : inv.status;
}

/** 409 for Paid/Cancelled, 410 for Expired (shared by /pay and cancel-tx). */
export function requirePayable(inv: InvoiceRecord, nowSecs: number): void {
  if (inv.status !== "Pending") throw conflict("InvoiceNotPending", `Invoice is already ${inv.status.toLowerCase()}`);
  if (nowSecs >= inv.expiresAt) throw gone("InvoiceExpired", "Invoice has expired");
}

export function invoiceView(d: AppDeps, pda: PublicKey, inv: InvoiceRecord, merchantOwner: PublicKey, snap: OracleSnapshot) {
  const { lamportsEst } = solForBtc(inv.btcAmount, snap, inv.slippageBps);
  return {
    pda: pda.toBase58(),
    merchant: inv.merchant.toBase58(),
    merchantOwner: merchantOwner.toBase58(),
    reference: inv.reference.toBase58(),
    myrSen: Number(inv.myrSen),
    usdCents: Number(inv.usdCents),
    btcAmount: inv.btcAmount.toString(),
    btcDisplay: btcDisplay(inv.btcAmount),
    slippageBps: inv.slippageBps,
    createdAt: inv.createdAt,
    expiresAt: inv.expiresAt,
    status: displayStatus(inv, d.clock.nowSecs()),
    solanaPayUrl: solanaPayUrl(d.config.publicBaseUrl, pda.toBase58()),
    estimatedSol: { lamports: lamportsEst.toString(), display: solDisplay(lamportsEst) },
  };
}

export function invoicesRoutes(d: AppDeps): Router {
  const r = Router();
  const ctx = { chain: d.chain, programs: d.programs, deployments: d.deployments };
  const payment = d.programs.payment;

  r.post("/invoices/create-tx", async (req, res) => {
    const body = (req.body ?? {}) as Body;
    const owner = parseWallet(body.merchant, "merchant");
    const myrSen = parseMyr(body.myrAmount);
    const merchant = await fetchMerchant(d.chain, payment, owner);
    if (!merchant) throw notFound("MerchantNotFound", "merchant not found; register first");
    d.memo.remember(merchant);
    const snap = await d.priceSync.ensureFresh("blocking");
    const reference = Keypair.generate().publicKey;
    const q = computeQuote(myrSen, snap, d.config.rateMicro, merchant.defaultSlippageBps);
    const { transaction, invoicePda } = await buildCreateInvoiceTx(ctx, owner, merchant.pda, reference, q);
    res.json({
      transaction,
      invoicePda: invoicePda.toBase58(),
      reference: reference.toBase58(),
      quote: quoteView(q, { ...snap, usdMyr: d.config.usdMyrRate, oracleUpdatedAt: snap.updatedAt }),
    });
  });

  r.get("/invoices", async (req, res) => {
    const owner = parsePubkey(req.query.merchant, "merchant");
    const pda = merchantPda(payment.programId, owner);
    const [rows, snap] = await Promise.all([listInvoices(d.chain, payment, pda), d.oracle.get()]);
    res.json({ invoices: rows.map((row) => invoiceView(d, row.pda, row.invoice, owner, snap)) });
  });

  r.get("/invoices/:pda", async (req, res) => {
    const pda = parsePubkey(req.params.pda, "pda");
    const inv = await fetchInvoiceRaw(d.chain, payment, pda);
    const [owner, snap] = await Promise.all([d.memo.resolve(d.chain, payment, inv.merchant), d.oracle.get()]);
    res.json(invoiceView(d, pda, inv, owner, snap));
  });

  r.post("/invoices/:pda/cancel-tx", async (req, res) => {
    const pda = parsePubkey(req.params.pda, "pda");
    const body = (req.body ?? {}) as Body;
    const owner = parseWallet(body.merchant, "merchant");
    const inv = await fetchInvoiceRaw(d.chain, payment, pda);
    requirePayable(inv, d.clock.nowSecs());
    // merchant = the invoice's Merchant PDA (never derived from the body), so a
    // non-owner gets a tx that fails on-chain with Unauthorized (AC 24).
    res.json({ transaction: await buildCancelTx(ctx, owner, inv.merchant, pda) });
  });
  return r;
}
