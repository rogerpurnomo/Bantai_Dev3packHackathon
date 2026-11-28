import * as os from "os";
import * as path from "path";

export const ROOT = path.resolve(__dirname, "..", "..");

export function expandHome(p: string): string {
  if (p === "~") return os.homedir();
  if (p.startsWith("~/")) return path.join(os.homedir(), p.slice(2));
  return p;
}

function envOr(name: string, fallback: string): string {
  const v = process.env[name];
  return v && v.trim() !== "" ? v.trim() : fallback;
}

/**
 * Script configuration from the environment. Keypair paths default to
 * ~/.config/solana/... (the only location outside the repo this project
 * writes to); the design's ~/.config/bantai/ path is moved under
 * ~/.config/solana/bantai/ for that reason.
 *
 * CLUSTER (devnet | localnet, default devnet) selects deployments/<cluster>.json
 * and the default RPC_URL, so the same scripts bootstrap a local validator or devnet.
 */
export function loadScriptEnv() {
  const cluster = envOr("CLUSTER", "devnet");
  if (cluster !== "devnet" && cluster !== "localnet") {
    throw new Error("CLUSTER must be devnet or localnet");
  }
  const priceSource = envOr("PRICE_SOURCE", "coingecko");
  if (priceSource !== "coingecko" && priceSource !== "pyth") {
    throw new Error("PRICE_SOURCE must be coingecko or pyth");
  }
  return {
    cluster: cluster as "devnet" | "localnet",
    rpcUrl: envOr("RPC_URL", cluster === "localnet" ? "http://127.0.0.1:8899" : "https://api.devnet.solana.com"),
    deployerKeypair: expandHome(envOr("DEPLOYER_KEYPAIR", "~/.config/solana/id.json")),
    oracleAuthorityKeypair: expandHome(
      envOr("ORACLE_AUTHORITY_KEYPAIR", "~/.config/solana/bantai/oracle-authority.json"),
    ),
    priceSource: priceSource as "coingecko" | "pyth",
    coingeckoUrl: envOr("COINGECKO_URL", "https://api.coingecko.com/api/v3").replace(/\/+$/, ""),
    hermesUrl: envOr("HERMES_URL", "https://hermes.pyth.network").replace(/\/+$/, ""),
    /** Optional. Sent as a Bearer token to Hermes (Pyth now requires a key). Never printed. */
    pythApiKey: process.env.PYTH_API_KEY?.trim() || undefined,
    usdMyrRate: envOr("USD_MYR_RATE", "4.4"),
  };
}

/** "4.4" -> 4_400_000n. Same rule as the backend's USD_MYR_RATE. */
export function parseRateMicro(rate: string): bigint {
  const m = /^(\d{1,3})(?:\.(\d{1,6}))?$/.exec(rate);
  if (!m) throw new Error(`USD_MYR_RATE must match ^\\d{1,3}(\\.\\d{1,6})?$`);
  const micro = BigInt(m[1]) * 1_000_000n + BigInt((m[2] ?? "").padEnd(6, "0"));
  if (micro <= 0n) throw new Error("USD_MYR_RATE must be > 0");
  return micro;
}
