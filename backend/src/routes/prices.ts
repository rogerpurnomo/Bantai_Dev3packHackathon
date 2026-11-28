import { Router } from "express";
import type { AppDeps } from "../deps";
import { priceDisplay } from "../quote";
import { API_LABEL } from "../prices/sync";

/** Honest label for where the oracle value came from (user decision: label the source). */
export function priceSourceLabel(d: AppDeps): { source: string; label: string } {
  const cluster = d.deployments.cluster;
  const api = API_LABEL[d.priceSync.feedName()];
  const last = d.priceSync.lastSource();
  if (last === "coingecko" || last === "pyth-hermes") {
    return { source: last, label: `${cluster}-oracle (synced from ${API_LABEL[last]})` };
  }
  if (last === "fallback-last-value") {
    return { source: last, label: `${cluster}-oracle (last good value; ${api} currently unavailable)` };
  }
  if (d.priceSync.status() === "disabled") {
    return { source: "oracle-unsynced", label: `${cluster}-oracle (set by the oracle authority; this server's price sync is disabled)` };
  }
  return { source: "oracle-unsynced", label: `${cluster}-oracle (${api} sync pending)` };
}

export function pricesRoutes(d: AppDeps): Router {
  const r = Router();
  r.get("/prices", async (_req, res) => {
    const snap = await d.priceSync.ensureFresh("background");
    const { source, label } = priceSourceLabel(d);
    res.json({
      solUsd: priceDisplay(snap.solUsd),
      btcUsd: priceDisplay(snap.btcUsd),
      usdMyr: d.config.usdMyrRate,
      source,
      sources: { solUsd: label, btcUsd: label, usdMyr: "fixed demo rate (env USD_MYR_RATE)" },
      oracleUpdatedAt: snap.updatedAt,
      fetchedAt: d.clock.nowSecs(),
    });
  });
  return r;
}
