import * as fs from "fs";
import * as path from "path";
import { ROOT } from "./env";

export type Cluster = "devnet" | "localnet";

/** deployments/<cluster>.json. devnet.json is committed; localnet.json is gitignored (addresses change per validator reset). */
export const deploymentsFile = (cluster: Cluster) => path.join(ROOT, "deployments", `${cluster}.json`);

/** Public cluster addresses (design §6.1 step 6). */
export type Deployments = {
  cluster: Cluster;
  paymentProgramId: string;
  mockSwapProgramId: string;
  btcMint: string;
  btcDecimals: 8;
  oracle: string;
  oracleAuthority: string;
  pool: string;
  btcVault: string;
  updatedAt: string;
};

export function readDeployments(file: string): Partial<Deployments> | null {
  if (!fs.existsSync(file)) return null;
  return JSON.parse(fs.readFileSync(file, "utf8")) as Partial<Deployments>;
}

/** Writes with sorted keys and 2-space indent so diffs stay stable. */
export function writeDeployments(d: Deployments, file: string): void {
  const sorted = Object.fromEntries(Object.entries(d).sort(([a], [b]) => a.localeCompare(b)));
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(sorted, null, 2) + "\n");
}
