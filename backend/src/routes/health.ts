import { Router } from "express";
import type { AppDeps } from "../deps";

const HEALTH_TIMEOUT_MS = 2000;

/** Always 200: it is also the Render health check and the keep-alive pinger target. */
export function healthRoutes(d: AppDeps): Router {
  const r = Router();
  r.get("/health", async (_req, res) => {
    const rpcReachable = await d.chain.getSlot(HEALTH_TIMEOUT_MS).then(
      () => true,
      () => false,
    );
    let oracleAgeSecs: number | null = null;
    if (rpcReachable) {
      const snap = await Promise.race([
        d.oracle.get().catch(() => null),
        new Promise<null>((r2) => setTimeout(() => r2(null), HEALTH_TIMEOUT_MS).unref()),
      ]);
      if (snap) oracleAgeSecs = Math.max(0, d.clock.nowSecs() - snap.updatedAt);
    }
    res.json({
      ok: true,
      cluster: d.deployments.cluster,
      programIds: {
        payment: d.deployments.paymentProgramId.toBase58(),
        mockSwap: d.deployments.mockSwapProgramId.toBase58(),
      },
      btcMint: d.deployments.btcMint.toBase58(),
      rpcReachable,
      oracleAgeSecs,
      priceSync: d.priceSync.status(),
      priceSource: d.priceSync.feedName(),
      oracleAuthorityLamports: d.priceSync.authorityLamports(),
    });
  });
  return r;
}
