// Pyth Hermes client (design §7.6), kept for switching back from CoinGecko
// (PRICE_SOURCE=pyth, optional PYTH_API_KEY). Same rules as scripts/lib/hermes.ts.

export const SOL_USD_FEED = "ef0d8b6fda2ceba41da15d4095d1da392a0d2f8ed0c6c7bc0f4cfac8c280b56d";
export const BTC_USD_FEED = "e62df6c8b4a85fe1a67db44dc12de5db330f7ac66b72dc658afedf0f4a415b43";
export const TARGET_EXPO = -8;
export const MAX_PUBLISH_AGE_SECS = 300;

export class HermesError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "HermesError";
  }
}

export type HermesPrices = { solUsd: bigint; btcUsd: bigint; publishTime: number };

/** Scales an integer price at `expo` to TARGET_EXPO (floor division when scaling down). */
export function normalizeToExpo8(price: bigint, expo: number): bigint {
  const delta = expo - TARGET_EXPO;
  if (delta >= 0) return price * 10n ** BigInt(delta);
  return price / 10n ** BigInt(-delta);
}

type ParsedFeed = { id?: unknown; price?: { price?: unknown; expo?: unknown; publish_time?: unknown } };

function readFeed(parsed: ParsedFeed[], id: string, label: string, nowSecs: number) {
  const feed = parsed.find((p) => typeof p.id === "string" && p.id.toLowerCase().replace(/^0x/, "") === id);
  if (!feed || !feed.price) throw new HermesError(`${label} feed missing from Hermes response`);
  const { price, expo, publish_time } = feed.price;
  if (typeof price !== "string" || !/^-?\d+$/.test(price)) throw new HermesError(`${label} price is not an integer string`);
  if (typeof expo !== "number" || !Number.isInteger(expo) || expo < -18 || expo > 18) {
    throw new HermesError(`${label} expo is invalid`);
  }
  if (typeof publish_time !== "number") throw new HermesError(`${label} publish_time missing`);
  if (nowSecs - publish_time > MAX_PUBLISH_AGE_SECS) {
    throw new HermesError(`${label} price is ${nowSecs - publish_time}s old`);
  }
  // DR-6: reject on the NORMALIZED value, so a tiny price that floors to 0 is caught here.
  const normalized = normalizeToExpo8(BigInt(price), expo);
  if (normalized <= 0n) throw new HermesError(`${label} price is not positive at expo -8`);
  return { value: normalized, publishTime: publish_time };
}

export async function fetchHermesPrices(
  hermesUrl: string,
  opts: { timeoutMs?: number; nowSecs?: number; fetchImpl?: typeof fetch; apiKey?: string } = {},
): Promise<HermesPrices> {
  const url =
    `${hermesUrl.replace(/\/+$/, "")}/v2/updates/price/latest` +
    `?ids[]=${SOL_USD_FEED}&ids[]=${BTC_USD_FEED}&parsed=true`;
  const doFetch = opts.fetchImpl ?? fetch;
  let body: unknown;
  try {
    const headers: Record<string, string> = opts.apiKey ? { Authorization: `Bearer ${opts.apiKey}` } : {};
    const res = await doFetch(url, { headers, signal: AbortSignal.timeout(opts.timeoutMs ?? 3000) });
    if (!res.ok) throw new HermesError(`Hermes HTTP ${res.status}`);
    body = await res.json();
  } catch (e) {
    if (e instanceof HermesError) throw e;
    throw new HermesError(`Hermes request failed: ${(e as Error).message}`);
  }
  const parsed = (body as { parsed?: unknown })?.parsed;
  if (!Array.isArray(parsed)) throw new HermesError("Hermes response has no parsed[]");
  const now = opts.nowSecs ?? Math.floor(Date.now() / 1000);
  const sol = readFeed(parsed as ParsedFeed[], SOL_USD_FEED, "SOL/USD", now);
  const btc = readFeed(parsed as ParsedFeed[], BTC_USD_FEED, "BTC/USD", now);
  return { solUsd: sol.value, btcUsd: btc.value, publishTime: Math.min(sol.publishTime, btc.publishTime) };
}
