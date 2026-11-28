import { createHash, timingSafeEqual } from "crypto";
import { Router } from "express";
import type { AppDeps } from "../deps";
import { unauthorized, unavailable } from "../errors";
import { log } from "../log";

const sha256 = (s: string) => createHash("sha256").update(s, "utf8").digest();

/** Fixed order (design §7.6): AdminDisabled -> 401 -> PriceSyncDisabled -> sync. */
export function adminRoutes(d: AppDeps): Router {
  const r = Router();
  r.post("/admin/sync-prices", async (req, res) => {
    const token = d.config.adminToken;
    if (!token) throw unavailable("AdminDisabled", "Admin endpoint is disabled (ADMIN_TOKEN not set)");
    const m = /^Bearer (.+)$/.exec(req.get("authorization") ?? "");
    if (!m || !timingSafeEqual(sha256(m[1]), sha256(token))) {
      log.info("admin auth failed", { path: req.path });
      throw unauthorized();
    }
    if (d.priceSync.status() === "disabled") {
      throw unavailable("PriceSyncDisabled", "Price sync is disabled (no oracle authority key, or it does not match)");
    }
    res.json(await d.priceSync.syncOnce());
  });
  return r;
}
