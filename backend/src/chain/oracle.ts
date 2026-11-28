// Reads the mock-swap oracle PDA with a 5 s cache (NFR-4). The expo is
// checked on every decode, including cache refills (design §7.3).
import { PublicKey } from "@solana/web3.js";
import type { Program } from "@anchor-lang/core";
import type { MockSwap } from "../generated/types/mock_swap";
import { internal, unavailable } from "../errors";
import { log } from "../log";
import type { Chain } from "./context";

export const ORACLE_EXPO = -8;
export const ORACLE_CACHE_MS = 5000;

export type OracleSnapshot = {
  authority: PublicKey;
  solUsd: bigint;
  btcUsd: bigint;
  expo: number;
  updatedAt: number;
  maxAgeSecs: number;
};

export interface OracleSource {
  get(): Promise<OracleSnapshot>;
  /** Last decoded snapshot regardless of cache age, or null. No I/O. */
  peek(): OracleSnapshot | null;
  invalidate(): void;
}

export class OracleReader implements OracleSource {
  private cached: { snap: OracleSnapshot; at: number } | null = null;
  private inflight: Promise<OracleSnapshot> | null = null;

  constructor(
    private readonly chain: Chain,
    private readonly mockSwap: Program<MockSwap>,
    private readonly oracle: PublicKey,
    private readonly nowMs: () => number = Date.now,
  ) {}

  async get(): Promise<OracleSnapshot> {
    if (this.cached && this.nowMs() - this.cached.at < ORACLE_CACHE_MS) return this.cached.snap;
    if (!this.inflight) {
      this.inflight = this.load().finally(() => {
        this.inflight = null;
      });
    }
    return this.inflight;
  }

  peek(): OracleSnapshot | null {
    return this.cached?.snap ?? null;
  }

  invalidate(): void {
    if (this.cached) this.cached.at = Number.NEGATIVE_INFINITY;
  }

  private async load(): Promise<OracleSnapshot> {
    const info = await this.chain.getAccountInfo(this.oracle);
    if (!info || !info.owner.equals(this.mockSwap.programId)) {
      throw unavailable("OracleUnavailable", "Price oracle account not found; run npm run setup:devnet");
    }
    const raw = this.mockSwap.coder.accounts.decode("oracle", info.data);
    if (raw.expo !== ORACLE_EXPO) {
      log.error("oracle expo mismatch", { expo: raw.expo, expected: ORACLE_EXPO });
      throw internal("OracleMisconfigured", "unexpected oracle expo");
    }
    const snap: OracleSnapshot = {
      authority: raw.authority,
      solUsd: BigInt(raw.solUsd.toString()),
      btcUsd: BigInt(raw.btcUsd.toString()),
      expo: raw.expo,
      updatedAt: Number(raw.updatedAt.toString()),
      maxAgeSecs: Number(raw.maxAgeSecs.toString()),
    };
    this.cached = { snap, at: this.nowMs() };
    return snap;
  }
}
