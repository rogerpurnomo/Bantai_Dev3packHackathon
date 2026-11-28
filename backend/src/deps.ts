import type { Config } from "./config";
import type { Deployments } from "./deployments";
import type { Chain, Programs } from "./chain/context";
import type { OracleSource } from "./chain/oracle";
import type { MerchantOwnerMemo } from "./chain/reads";
import type { PriceSyncLike } from "./prices/sync";

/** Everything createApp needs, injected so HTTP tests can use fakes (design §7.1). */
export type AppDeps = {
  config: Config;
  deployments: Deployments;
  chain: Chain;
  /** Coders and instruction builders only (no I/O). */
  programs: Programs;
  oracle: OracleSource;
  priceSync: PriceSyncLike;
  memo: MerchantOwnerMemo;
  clock: { nowSecs(): number };
};

export type Body = Record<string, unknown>;
