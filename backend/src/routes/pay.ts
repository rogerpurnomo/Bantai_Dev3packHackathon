// Solana Pay transaction request (GET + POST /pay/:pda).
import { Router } from "express";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import type { AppDeps, Body } from "../deps";
import { fetchInvoiceRaw } from "../chain/reads";
import { buildPayTx } from "../chain/txBuilder";
import { centsDisplay, formatFixed, solForBtc } from "../quote";
import { parsePubkey, parseWallet } from "../validate";
import { requirePayable } from "./invoices";

/** DR-5: appended when the merchant's BTC token account does not exist yet (the buyer pays its rent). */
export const ATA_RENT_SUFFIX = " + ~0.002 SOL one-time token account rent";

/** lamports -> SOL with 4 decimals, truncated (design example: 30,336,000 -> "0.0303"). */
const sol4 = (lamports: bigint) => formatFixed(lamports / 100_000n, 4);

export function payRoutes(d: AppDeps): Router {
  const r = Router();
  const payment = d.programs.payment;

  // Format check only, no chain read, so wallets get a fast answer (design §13 item 8).
  r.get("/pay/:pda", (req, res) => {
    parsePubkey(req.params.pda, "pda");
    res.json({ label: "Bantai", icon: d.config.payIconUrl });
  });

  r.post("/pay/:pda", async (req, res) => {
    const pda = parsePubkey(req.params.pda, "pda");
    const body = (req.body ?? {}) as Body;
    const buyer = parseWallet(body.account, "account");
    const inv = await fetchInvoiceRaw(d.chain, payment, pda);
    requirePayable(inv, d.clock.nowSecs());
    const merchantOwner = await d.memo.resolve(d.chain, payment, inv.merchant);
    const merchantAta = getAssociatedTokenAddressSync(d.deployments.btcMint, merchantOwner);
    const [ataInfo, snap] = await Promise.all([d.chain.getAccountInfo(merchantAta), d.priceSync.ensureFresh("blocking")]);
    const { lamportsEst, maxLamports } = solForBtc(inv.btcAmount, snap, inv.slippageBps);
    const transaction = await buildPayTx(
      { chain: d.chain, programs: d.programs, deployments: d.deployments },
      { buyer, invoice: pda, merchant: inv.merchant, merchantOwner, merchantAta, reference: inv.reference, maxLamports },
    );
    let message = `Pay RM ${centsDisplay(inv.myrSen)} to Bantai merchant (≈${sol4(lamportsEst)} SOL → test BTC)`;
    if (!ataInfo) message += ATA_RENT_SUFFIX;
    res.json({ transaction, message });
  });
  return r;
}
