// Cluster addresses (test BTC mint, oracle, pool, vault) loaded at startup from
// the file the config points at (CLUSTER / DEPLOYMENTS_FILE), so switching
// localnet <-> devnet needs no code change. Produced by `npm run setup:devnet`
// + `npm run sync` at the repo root.
import * as fs from "fs";
import { PublicKey } from "@solana/web3.js";
import { ConfigError, type Cluster } from "./config";
import { oraclePda, poolPda, vaultPda } from "./chain/pdas";

export type Deployments = {
  cluster: Cluster;
  paymentProgramId: PublicKey;
  mockSwapProgramId: PublicKey;
  btcMint: PublicKey;
  btcDecimals: 8;
  oracle: PublicKey;
  oracleAuthority: PublicKey;
  pool: PublicKey;
  btcVault: PublicKey;
};

const KEYS = ["paymentProgramId", "mockSwapProgramId", "btcMint", "oracle", "oracleAuthority", "pool", "btcVault"] as const;

export function loadDeployments(
  file: string,
  expected: { cluster: Cluster; paymentProgramId: string; mockSwapProgramId: string },
): Deployments {
  const fail = (reason: string): never => {
    throw new ConfigError(`Config error: DEPLOYMENTS_FILE: ${file} ${reason}`);
  };
  if (!fs.existsSync(file)) {
    fail(
      `not found; run ${expected.cluster === "devnet" ? "" : `CLUSTER=${expected.cluster} `}npm run setup:devnet ` +
        "and npm run sync at the repo root",
    );
  }
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(fs.readFileSync(file, "utf8")) as Record<string, unknown>;
  } catch {
    return fail("is not valid JSON");
  }
  if (raw.cluster !== expected.cluster) fail(`is for cluster ${String(raw.cluster)}, but CLUSTER=${expected.cluster}`);
  if (raw.btcDecimals !== 8) fail("must have btcDecimals 8");
  const pk: Partial<Record<(typeof KEYS)[number], PublicKey>> = {};
  for (const k of KEYS) {
    try {
      pk[k] = new PublicKey(raw[k] as string);
    } catch {
      fail(`has an invalid ${k}`);
    }
  }
  const d = { cluster: expected.cluster, btcDecimals: 8 as const, ...pk } as Deployments;
  if (d.paymentProgramId.toBase58() !== expected.paymentProgramId || d.mockSwapProgramId.toBase58() !== expected.mockSwapProgramId) {
    fail("program IDs do not match the bundled IDLs; run npm run sync");
  }
  const derivedPool = poolPda(d.mockSwapProgramId, d.btcMint);
  if (!d.oracle.equals(oraclePda(d.mockSwapProgramId))) fail("oracle is not the mock-swap oracle PDA");
  if (!d.pool.equals(derivedPool)) fail("pool is not the pool PDA for btcMint");
  if (!d.btcVault.equals(vaultPda(d.mockSwapProgramId, derivedPool))) fail("btcVault is not the vault PDA for pool");
  return d;
}
