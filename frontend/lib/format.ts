const cents = (n: number) => `${Math.floor(n / 100)}.${String(n % 100).padStart(2, "0")}`;

export const formatMyr = (myrSen: number) => `RM ${cents(myrSen)}`;
export const formatUsd = (usdCents: number) => `$${cents(usdCents)}`;
export const formatSlippage = (bps: number) => `${(bps / 100).toFixed(2)}%`;
export const formatTime = (unixSecs: number) => new Date(unixSecs * 1000).toLocaleString();
export const shortKey = (k: string) => (k.length > 10 ? `${k.slice(0, 4)}…${k.slice(-4)}` : k);

export function formatCountdown(secs: number): string {
  const s = Math.max(0, Math.floor(secs));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** Same rule as the backend's parseMyr: up to 5 integer digits, up to 2 decimals, RM 0.01 to RM 10,000. */
const MYR_RE = /^\d{1,5}(\.\d{1,2})?$/;
export function myrHint(v: string): string | null {
  if (v === "") return null;
  if (!MYR_RE.test(v)) return "Enter an amount like 20 or 20.50 (max 2 decimals)";
  const [i, f = ""] = v.split(".");
  const sen = Number(i) * 100 + Number(f.padEnd(2, "0"));
  if (sen < 1 || sen > 1_000_000) return "Amount must be between RM 0.01 and RM 10,000";
  return null;
}

// Default local validator RPC (solana-test-validator). Used only to build Explorer
// links and the wallet's cluster hint when the backend reports cluster "localnet".
export const LOCALNET_RPC = "http://127.0.0.1:8899";

export function explorerAddressUrl(address: string, cluster: string | null): string {
  const base = `https://explorer.solana.com/address/${address}`;
  if (cluster === "localnet") return `${base}?cluster=custom&customUrl=${encodeURIComponent(LOCALNET_RPC)}`;
  return `${base}?cluster=devnet`;
}
