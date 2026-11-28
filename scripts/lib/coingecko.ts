// CoinGecko keyless price client (user decision: CoinGecko replaces Pyth Hermes,
// which now needs an API key). Same rules as backend/src/prices/coingecko.ts.
export const TARGET_EXPO = -8;
/** CoinGecko's free simple/price data refreshes every 1-2 minutes; older than this is rejected. */
export const MAX_UPDATE_AGE_SECS = 600;

export class PriceApiError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PriceApiError";
  }
}

export type ApiPrices = { solUsd: bigint; btcUsd: bigint; publishTime: number };

/** USD float -> integer at expo -8 via its fixed 8-decimal string (no float multiply). */
export function usdToExpo8(v: number): bigint {
  if (typeof v !== "number" || !Number.isFinite(v) || v <= 0 || v >= 1e12) {
    throw new PriceApiError("price is not a positive finite number below 1e12");
  }
  const [int, frac = ""] = v.toFixed(8).split(".");
  return BigInt(int) * 10n ** 8n + BigInt(frac.padEnd(8, "0"));
}

type Coin = { usd?: unknown; last_updated_at?: unknown };

function readCoin(body: Record<string, unknown>, id: string, label: string, nowSecs: number) {
  const coin = body[id] as Coin | undefined;
  if (!coin || typeof coin !== "object") throw new PriceApiError(`${label} missing from CoinGecko response`);
  if (typeof coin.usd !== "number") throw new PriceApiError(`${label} usd price missing`);
  if (typeof coin.last_updated_at !== "number") throw new PriceApiError(`${label} last_updated_at missing`);
  if (nowSecs - coin.last_updated_at > MAX_UPDATE_AGE_SECS) {
    throw new PriceApiError(`${label} price is ${nowSecs - coin.last_updated_at}s old`);
  }
  const value = usdToExpo8(coin.usd);
  // Same rule as DR-6: reject when the normalized value is not positive.
  if (value <= 0n) throw new PriceApiError(`${label} price is not positive at expo -8`);
  return { value, publishTime: coin.last_updated_at };
}

export async function fetchCoinGeckoPrices(
  baseUrl: string,
  opts: { timeoutMs?: number; nowSecs?: number; fetchImpl?: typeof fetch } = {},
): Promise<ApiPrices> {
  const url =
    `${baseUrl.replace(/\/+$/, "")}/simple/price` +
    "?ids=solana,bitcoin&vs_currencies=usd&include_last_updated_at=true&precision=full";
  const doFetch = opts.fetchImpl ?? fetch;
  let body: unknown;
  try {
    const res = await doFetch(url, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(opts.timeoutMs ?? 3000),
    });
    if (!res.ok) throw new PriceApiError(`CoinGecko HTTP ${res.status}`);
    body = await res.json();
  } catch (e) {
    if (e instanceof PriceApiError) throw e;
    throw new PriceApiError(`CoinGecko request failed: ${(e as Error).message}`);
  }
  if (!body || typeof body !== "object") throw new PriceApiError("CoinGecko response is not an object");
  const now = opts.nowSecs ?? Math.floor(Date.now() / 1000);
  const sol = readCoin(body as Record<string, unknown>, "solana", "SOL/USD", now);
  const btc = readCoin(body as Record<string, unknown>, "bitcoin", "BTC/USD", now);
  return { solUsd: sol.value, btcUsd: btc.value, publishTime: Math.min(sol.publishTime, btc.publishTime) };
}
