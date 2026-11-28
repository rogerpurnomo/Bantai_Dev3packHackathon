// The frontend's only connection to the outside world: the Bantai backend at
// NEXT_PUBLIC_API_URL. There is no RPC usage in the frontend.

const TIMEOUT_MS = 70_000; // free hosting cold starts can take up to a minute
const SLOW_MS = 5_000;

export const API_BASE = (process.env.NEXT_PUBLIC_API_URL ?? "").trim().replace(/\/+$/, "");
export const API_CONFIGURED = API_BASE !== "";

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

// --- "Waking the backend" hint: counts requests that have been pending > 5 s.
let slowCount = 0;
const listeners = new Set<() => void>();
function setSlow(delta: number) {
  slowCount += delta;
  listeners.forEach((l) => l());
}
export function subscribeSlow(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
export const getSlowCount = () => slowCount;

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  if (!API_CONFIGURED) {
    throw new ApiError(0, "ConfigError", "NEXT_PUBLIC_API_URL is not set; the frontend cannot reach the backend.");
  }
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  const signal = init.signal ? AbortSignal.any([init.signal, timeout]) : timeout;
  const headers = new Headers(init.headers);
  if (init.body !== undefined && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");

  let slow = false;
  const slowTimer = setTimeout(() => {
    slow = true;
    setSlow(1);
  }, SLOW_MS);
  try {
    let res: Response;
    try {
      res = await fetch(API_BASE + path, { ...init, headers, signal });
    } catch (err) {
      if (init.signal?.aborted) throw err; // caller cancelled: let it propagate as AbortError
      if (timeout.aborted) throw new ApiError(0, "Timeout", "The backend did not answer within 70 s. Please retry.");
      throw new ApiError(0, "NetworkError", "Cannot reach the backend. Check your connection and retry.");
    }
    const text = await res.text();
    let body: unknown = null;
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      body = null;
    }
    if (!res.ok) {
      const e = (body as { error?: { code?: unknown; message?: unknown } } | null)?.error;
      throw new ApiError(
        res.status,
        typeof e?.code === "string" ? e.code : "HttpError",
        typeof e?.message === "string" ? e.message : `Backend returned HTTP ${res.status}`,
      );
    }
    return body as T;
  } finally {
    clearTimeout(slowTimer);
    if (slow) setSlow(-1);
  }
}

// --- Response shapes (backend design §7.4)
export type Health = {
  ok: boolean;
  cluster: string;
  btcMint?: string;
  rpcReachable: boolean;
  priceSync: string;
  priceSource?: string;
};

export type QuoteResponse = {
  myr: string;
  myrSen: number;
  usd: string;
  usdCents: number;
  btc: { baseUnits: string; display: string };
  sol: { lamportsEstimate: string; display: string; maxLamports: string };
  slippageBps: number;
  prices: { solUsd: string; btcUsd: string; usdMyr: string; oracleUpdatedAt: number };
};

export type MerchantResponse = {
  merchantPda: string;
  owner: string;
  payoutMint: string;
  defaultSlippageBps: number;
};

export type InvoiceStatus = "Pending" | "Paid" | "Cancelled" | "Expired";

export type InvoiceView = {
  pda: string;
  merchant: string;
  merchantOwner: string;
  reference: string;
  myrSen: number;
  usdCents: number;
  btcAmount: string;
  btcDisplay: string;
  slippageBps: number;
  createdAt: number;
  expiresAt: number;
  status: InvoiceStatus;
  solanaPayUrl: string;
  estimatedSol: { lamports: string; display: string };
};

export type TxResponse = { transaction: string };
