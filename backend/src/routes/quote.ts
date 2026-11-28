import { Router } from "express";
import type { AppDeps } from "../deps";
import { DEFAULT_SLIPPAGE_BPS, computeQuote, quoteView } from "../quote";
import { parseMyr } from "../validate";

export function quoteRoutes(d: AppDeps): Router {
  const r = Router();
  r.get("/quote", async (req, res) => {
    const myrSen = parseMyr(req.query.myr);
    const snap = await d.priceSync.ensureFresh("background");
    const q = computeQuote(myrSen, snap, d.config.rateMicro, DEFAULT_SLIPPAGE_BPS);
    res.json(quoteView(q, { ...snap, usdMyr: d.config.usdMyrRate, oracleUpdatedAt: snap.updatedAt }));
  });
  return r;
}
