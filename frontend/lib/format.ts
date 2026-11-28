const cents = (n: number) => `${Math.floor(n / 100)}.${String(n % 100).padStart(2, "0")}`;

export const formatMyr = (myrSen: number) => `RM ${cents(myrSen)}`;
export const formatUsd = (usdCents: number) => `$${cents(usdCents)}`;
/** 200 -> "2%", 150 -> "1.5%". */
export const formatSlippage = (bps: number) => `${Number((bps / 100).toFixed(2))}%`;
export const formatTime = (unixSecs: number) => new Date(unixSecs * 1000).toLocaleString();
export const shortKey = (k: string, n = 4) => (k.length > 2 * n + 2 ? `${k.slice(0, n)}…${k.slice(-n)}` : k);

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

function explorerQuery(cluster: string | null): string {
  if (cluster === "localnet") return `?cluster=custom&customUrl=${encodeURIComponent(LOCALNET_RPC)}`;
  return "?cluster=devnet";
}

export function explorerTxUrl(signature: string, cluster: string | null): string {
  return `https://explorer.solana.com/tx/${signature}${explorerQuery(cluster)}`;
}

/** Chip label for the backend's cluster ("Devnet" until /health answers). */
export const clusterLabel = (cluster: string | null) => (cluster === "localnet" ? "Localnet" : "Devnet");

/** "just now", "5 min ago", "3 h ago", else a short date. */
export function formatRelative(unixSecs: number, nowSecs: number): string {
  const d = Math.max(0, nowSecs - unixSecs);
  if (d < 60) return "just now";
  if (d < 3600) return `${Math.floor(d / 60)} min ago`;
  if (d < 86400) return `${Math.floor(d / 3600)} h ago`;
  return new Date(unixSecs * 1000).toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

/** "Today, 2:41 PM" or "12 Nov, 2:41 PM". */
export function formatDayTime(unixSecs: number): string {
  const date = new Date(unixSecs * 1000);
  const time = date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  const day =
    date.toDateString() === new Date().toDateString()
      ? "Today"
      : date.toLocaleDateString(undefined, { day: "numeric", month: "short" });
  return `${day}, ${time}`;
}

export const isToday = (unixSecs: number) => new Date(unixSecs * 1000).toDateString() === new Date().toDateString();

export function explorerAddressUrl(address: string, cluster: string | null): string {
  return `https://explorer.solana.com/address/${address}${explorerQuery(cluster)}`;
}

/** Backend SOL estimate ("0.064511771") shortened to 4 decimals for display ("0.0645"). */
export const formatSolEstimate = (display: string) => {
  const n = Number(display);
  return Number.isFinite(n) ? n.toFixed(4) : display;
};
