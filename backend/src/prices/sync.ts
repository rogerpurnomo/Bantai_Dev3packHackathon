// Oracle price sync (design §7.6, user decision: CoinGecko is the default source).
// Price chain: fresh API value -> last good value (the oracle keeps it; republished
// only when the oracle is about to go stale) -> fixed demo prices (used by
// setup when the oracle is first created). Every result names its source.
import { BN } from "@anchor-lang/core";
import { Keypair, PublicKey, Transaction } from "@solana/web3.js";
import type { Program } from "@anchor-lang/core";
import type { MockSwap } from "../generated/types/mock_swap";
import { HttpError, unavailable } from "../errors";
import { log } from "../log";
import type { Chain } from "../chain/context";
import type { OracleSnapshot, OracleSource } from "../chain/oracle";
import type { ErrorTables } from "../chain/anchorErrors";
import { confirmSignature } from "../chain/submit";
import { priceDisplay } from "../quote";

export type ApiSourceName = "coingecko" | "pyth-hermes";
export type SyncSource = ApiSourceName | "fallback-last-value";
export type PriceFeed = { name: ApiSourceName; fetch(): Promise<{ solUsd: bigint; btcUsd: bigint }> };
export type SyncResult = { source: SyncSource; solUsd: string; btcUsd: string; signature?: string; warning?: string };
export type SyncStatus = "enabled" | "disabled" | "unverified";

export const LOW_BALANCE_LAMPORTS = 50_000_000;
const BALANCE_CHECK_SECS = 600;
const BLOCKING_RACE_MS = 6000;
const SIGN_MARGIN_SECS = 120;
/** Republish the last good value when the oracle is this close to max_age. */
const REPUBLISH_MARGIN_SECS = 300;

export const API_LABEL: Record<ApiSourceName, string> = { coingecko: "CoinGecko", "pyth-hermes": "Pyth Hermes" };

export interface PriceSyncLike {
  status(): SyncStatus;
  isEnabled(): boolean;
  lastSource(): SyncSource | null;
  feedName(): ApiSourceName;
  authorityLamports(): string | null;
  syncOnce(): Promise<SyncResult>;
  ensureFresh(mode: "background" | "blocking"): Promise<OracleSnapshot>;
}

export type PriceSyncDeps = {
  chain: Chain;
  oracle: OracleSource;
  mockSwap: Program<MockSwap>;
  oraclePda: PublicKey;
  errorTables: ErrorTables;
  authority: Keypair | null;
  feed: PriceFeed;
  intervalSecs: number;
  onDemandRefreshSecs: number;
  nowSecs?: () => number;
};

export class PriceSync implements PriceSyncLike {
  private verified: "pending" | "ok" | "mismatch" = "pending";
  private inflight: Promise<SyncResult> | null = null;
  private lastBalanceCheck: number | null = null;
  private balance: number | null = null;
  private lastGood: { solUsd: bigint; btcUsd: bigint } | null = null;
  private last: SyncSource | null = null;
  private timer: NodeJS.Timeout | null = null;
  private readonly now: () => number;

  constructor(private readonly d: PriceSyncDeps) {
    this.now = d.nowSecs ?? (() => Math.floor(Date.now() / 1000));
  }

  status(): SyncStatus {
    if (!this.d.authority || this.verified === "mismatch") return "disabled";
    return this.verified === "ok" ? "enabled" : "unverified";
  }

  isEnabled(): boolean {
    return this.status() !== "disabled";
  }

  lastSource(): SyncSource | null {
    return this.last;
  }

  feedName(): ApiSourceName {
    return this.d.feed.name;
  }

  authorityLamports(): string | null {
    return this.d.authority && this.balance !== null ? String(this.balance) : null;
  }

  syncOnce(): Promise<SyncResult> {
    if (!this.inflight) {
      this.inflight = this.run().finally(() => {
        this.inflight = null;
      });
    }
    return this.inflight;
  }

  private disabledError() {
    return unavailable("PriceSyncDisabled", "Price sync is disabled (no oracle authority key, or it does not match)");
  }

  private async run(): Promise<SyncResult> {
    if (this.status() === "disabled") throw this.disabledError();
    const authority = this.d.authority!;
    if (this.verified === "pending") {
      let snap: OracleSnapshot;
      try {
        snap = await this.d.oracle.get();
      } catch (e) {
        const cached = this.d.oracle.peek();
        if (cached) return this.fallbackResult(cached, "oracle read failed; authority not verified yet");
        throw e;
      }
      if (!snap.authority.equals(authority.publicKey)) {
        this.verified = "mismatch";
        log.warn("oracle authority mismatch; price sync disabled", {
          expected: authority.publicKey.toBase58(),
          actual: snap.authority.toBase58(),
        });
        throw this.disabledError();
      }
      this.verified = "ok";
    }
    await this.checkBalance(authority.publicKey);

    let prices: { solUsd: bigint; btcUsd: bigint };
    try {
      prices = await this.d.feed.fetch();
    } catch (e) {
      const reason = (e as Error).message;
      log.warn("price api failed", { source: this.d.feed.name, reason });
      return this.fallback(`${API_LABEL[this.d.feed.name]} unavailable: ${reason}`);
    }
    let signature: string;
    try {
      signature = await this.sendUpdate(authority, prices);
    } catch (e) {
      const reason = e instanceof HttpError ? `${e.code}: ${e.message}` : (e as Error).message;
      log.warn("oracle update failed", { reason });
      return this.fallback(`oracle update failed: ${reason}`);
    }
    this.lastGood = prices;
    this.last = this.d.feed.name;
    this.d.oracle.invalidate();
    log.info("oracle updated", { solUsd: priceDisplay(prices.solUsd), btcUsd: priceDisplay(prices.btcUsd), sig: signature });
    return {
      source: this.d.feed.name,
      solUsd: priceDisplay(prices.solUsd),
      btcUsd: priceDisplay(prices.btcUsd),
      signature,
    };
  }

  private fallbackResult(snap: OracleSnapshot, warning: string, signature?: string): SyncResult {
    this.last = "fallback-last-value";
    return {
      source: "fallback-last-value",
      solUsd: priceDisplay(snap.solUsd),
      btcUsd: priceDisplay(snap.btcUsd),
      ...(signature ? { signature } : {}),
      warning,
    };
  }

  /** The oracle already holds the last good value. Republish it only when it is about to go stale. */
  private async fallback(warning: string): Promise<SyncResult> {
    const snap = await this.d.oracle.get(); // RPC failure here -> 502 (step 5)
    const age = this.now() - snap.updatedAt;
    if (age < snap.maxAgeSecs - REPUBLISH_MARGIN_SECS) return this.fallbackResult(snap, warning);
    const prices = this.lastGood ?? { solUsd: snap.solUsd, btcUsd: snap.btcUsd };
    try {
      const sig = await this.sendUpdate(this.d.authority!, prices);
      this.d.oracle.invalidate();
      log.warn("republished last good prices to keep the oracle fresh", { sig });
      return this.fallbackResult(
        { ...snap, ...prices },
        `${warning}; re-published the last good value so swaps keep working`,
        sig,
      );
    } catch (e) {
      log.warn("oracle republish failed", { reason: (e as Error).message });
      return this.fallbackResult(snap, warning);
    }
  }

  private async checkBalance(pk: PublicKey): Promise<void> {
    const now = this.now();
    if (this.lastBalanceCheck !== null && now - this.lastBalanceCheck < BALANCE_CHECK_SECS) return;
    this.lastBalanceCheck = now;
    try {
      this.balance = await this.d.chain.getBalance(pk);
      if (this.balance < LOW_BALANCE_LAMPORTS) log.warn("oracle authority balance low", { lamports: this.balance });
    } catch (e) {
      log.warn("oracle authority balance check failed", { reason: (e as Error).message });
    }
  }

  private async sendUpdate(authority: Keypair, p: { solUsd: bigint; btcUsd: bigint }): Promise<string> {
    const ix = await this.d.mockSwap.methods
      .updatePrices(new BN(p.solUsd.toString()), new BN(p.btcUsd.toString()))
      .accountsStrict({ authority: authority.publicKey, oracle: this.d.oraclePda })
      .instruction();
    const { blockhash, lastValidBlockHeight } = await this.d.chain.getLatestBlockhash();
    const tx = new Transaction({ feePayer: authority.publicKey, blockhash, lastValidBlockHeight }).add(ix);
    tx.sign(authority);
    const sig = await this.d.chain.sendRawTransaction(tx.serialize());
    await confirmSignature({ chain: this.d.chain, paymentProgramId: PublicKey.default, errorTables: this.d.errorTables }, sig, 30_000);
    return sig;
  }

  /**
   * Render sleep handling. background: fire a sync and answer from the current value.
   * blocking: wait up to 6 s for a sync, then 503 OracleStale if the value would fail on-chain.
   */
  async ensureFresh(mode: "background" | "blocking"): Promise<OracleSnapshot> {
    let snap = await this.d.oracle.get();
    if (this.isEnabled() && this.now() - snap.updatedAt > this.d.onDemandRefreshSecs) {
      if (mode === "background") {
        this.syncOnce().catch((e) => log.warn("background price sync failed", { reason: (e as Error).message }));
      } else {
        await Promise.race([
          this.syncOnce().catch(() => undefined),
          new Promise((r) => setTimeout(r, BLOCKING_RACE_MS).unref()),
        ]);
        snap = await this.d.oracle.get();
      }
    }
    if (mode === "blocking" && this.now() - snap.updatedAt >= snap.maxAgeSecs - SIGN_MARGIN_SECS) {
      throw unavailable("OracleStale", "Price oracle is stale; try again shortly");
    }
    return snap;
  }

  start(): void {
    if (!this.d.authority || this.timer) return;
    const tick = () => {
      if (!this.isEnabled()) return;
      this.syncOnce().catch((e) => log.warn("price sync failed", { reason: (e as Error).message }));
    };
    tick();
    this.timer = setInterval(tick, this.d.intervalSecs * 1000);
    this.timer.unref();
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }
}
