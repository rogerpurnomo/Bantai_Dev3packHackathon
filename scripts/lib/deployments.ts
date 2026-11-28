import * as fs from "fs";
import * as path from "path";
import { ROOT } from "./env";

export const DEPLOYMENTS_FILE = path.join(ROOT, "deployments", "devnet.json");

/** Public devnet addresses (committed; design §6.1 step 6). */
export type Deployments = {
  cluster: "devnet";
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

export function readDeployments(file = DEPLOYMENTS_FILE): Partial<Deployments> | null {
  if (!fs.existsSync(file)) return null;
  return JSON.parse(fs.readFileSync(file, "utf8")) as Partial<Deployments>;
}

/** Writes with sorted keys and 2-space indent so diffs stay stable. */
export function writeDeployments(d: Deployments, file = DEPLOYMENTS_FILE): void {
  const sorted = Object.fromEntries(Object.entries(d).sort(([a], [b]) => a.localeCompare(b)));
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(sorted, null, 2) + "\n");
}
