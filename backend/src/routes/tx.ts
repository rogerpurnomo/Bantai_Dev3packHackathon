import { Router } from "express";
import type { AppDeps, Body } from "../deps";
import { submitSignedTx } from "../chain/submit";

export function txRoutes(d: AppDeps): Router {
  const r = Router();
  r.post("/tx/submit", async (req, res) => {
    const body = (req.body ?? {}) as Body;
    const out = await submitSignedTx(
      { chain: d.chain, paymentProgramId: d.programs.payment.programId, errorTables: d.programs.errorTables },
      body.transaction,
    );
    res.json(out);
  });
  return r;
}
