import { Router } from "express";
import type { AppDeps, Body } from "../deps";
import { conflict, notFound } from "../errors";
import { merchantPda } from "../chain/pdas";
import { fetchMerchant } from "../chain/reads";
import { buildRegisterTx } from "../chain/txBuilder";
import { parsePubkey, parseWallet } from "../validate";

export function merchantsRoutes(d: AppDeps): Router {
  const r = Router();
  const ctx = { chain: d.chain, programs: d.programs, deployments: d.deployments };

  r.post("/merchants/register-tx", async (req, res) => {
    const body = (req.body ?? {}) as Body;
    const owner = parseWallet(body.merchant, "merchant");
    const pda = merchantPda(d.programs.payment.programId, owner);
    if (await d.chain.getAccountInfo(pda)) {
      throw conflict("MerchantAlreadyRegistered", "This wallet is already registered as a merchant");
    }
    const { transaction, merchantPda: m } = await buildRegisterTx(ctx, owner);
    res.json({ transaction, merchantPda: m.toBase58() });
  });

  r.get("/merchants/:pubkey", async (req, res) => {
    const owner = parsePubkey(req.params.pubkey, "pubkey");
    const m = await fetchMerchant(d.chain, d.programs.payment, owner);
    if (!m) throw notFound("MerchantNotFound", "merchant not found");
    d.memo.remember(m);
    res.json({
      merchantPda: m.pda.toBase58(),
      owner: m.owner.toBase58(),
      payoutMint: m.payoutMint.toBase58(),
      defaultSlippageBps: m.defaultSlippageBps,
    });
  });
  return r;
}
