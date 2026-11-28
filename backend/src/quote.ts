// Quote math (design §7.3). bigint only; prices are oracle raw values at expo -8.

export type PriceSnap = { solUsd: bigint; btcUsd: bigint };

export type Quote = {
  myrSen: bigint;
  usdCents: bigint;
  btcBase: bigint;
  lamportsEst: bigint;
  maxLamports: bigint;
  slippageBps: number;
};

export const DEFAULT_SLIPPAGE_BPS = 200;

export const ceilDiv = (a: bigint, b: bigint): bigint => (a + b - 1n) / b;

/** round-half-up(myrSen * 10^6 / rateMicro) */
export function myrSenToUsdCents(myrSen: bigint, rateMicro: bigint): bigint {
  return (2n * myrSen * 1_000_000n + rateMicro) / (2n * rateMicro);
}

/** ceil(usdCents * 10^8 / (btcUsd * 100)) with btcUsd = raw / 10^8. */
export function btcForUsdCents(usdCents: bigint, btcUsdRaw: bigint): bigint {
  return ceilDiv(usdCents * 10n ** 14n, btcUsdRaw);
}

/** Prices a stored BTC amount. lamportsEst is identical to the on-chain swap formula. */
export function solForBtc(
  btcBase: bigint,
  snap: PriceSnap,
  slippageBps: number,
): { lamportsEst: bigint; maxLamports: bigint } {
  const lamportsEst = ceilDiv(btcBase * snap.btcUsd * 10n, snap.solUsd);
  const maxLamports = ceilDiv(lamportsEst * (10_000n + BigInt(slippageBps)), 10_000n);
  return { lamportsEst, maxLamports };
}

/** New quotes (GET /quote, POST /invoices/create-tx). */
export function computeQuote(myrSen: bigint, snap: PriceSnap, rateMicro: bigint, slippageBps: number): Quote {
  const usdCents = myrSenToUsdCents(myrSen, rateMicro);
  const btcBase = btcForUsdCents(usdCents, snap.btcUsd);
  return { myrSen, usdCents, btcBase, ...solForBtc(btcBase, snap, slippageBps), slippageBps };
}

// ---------- display ----------

/** Fixed-point integer -> decimal string with exactly `decimals` places. */
export function formatFixed(v: bigint, decimals: number): string {
  const neg = v < 0n;
  const abs = neg ? -v : v;
  const s = abs.toString().padStart(decimals + 1, "0");
  const out = decimals === 0 ? s : `${s.slice(0, -decimals)}.${s.slice(-decimals)}`;
  return neg ? `-${out}` : out;
}

/** Trims trailing zeros but keeps at least `minDecimals`. */
export function trimDecimals(s: string, minDecimals: number): string {
  const dot = s.indexOf(".");
  if (dot < 0) return minDecimals > 0 ? `${s}.${"0".repeat(minDecimals)}` : s;
  let end = s.length;
  while (end > dot + 1 + minDecimals && s[end - 1] === "0") end--;
  if (end === dot + 1) end = dot; // no decimals left
  return s.slice(0, end);
}

export const btcDisplay = (base: bigint) => formatFixed(base, 8);
export const solDisplay = (lamports: bigint) => trimDecimals(formatFixed(lamports, 9), 4);
export const centsDisplay = (cents: bigint) => formatFixed(cents, 2);
/** Oracle raw (expo -8) -> "150.12" ... "150.12345678" (2 to 8 decimals). */
export const priceDisplay = (raw: bigint) => trimDecimals(formatFixed(raw, 8), 2);

/** The /quote JSON shape (also embedded in create-tx). */
export function quoteView(
  q: Quote,
  prices: { solUsd: bigint; btcUsd: bigint; usdMyr: string; oracleUpdatedAt: number },
) {
  return {
    myr: centsDisplay(q.myrSen),
    myrSen: Number(q.myrSen),
    usd: centsDisplay(q.usdCents),
    usdCents: Number(q.usdCents),
    btc: { baseUnits: q.btcBase.toString(), display: btcDisplay(q.btcBase) },
    sol: {
      lamportsEstimate: q.lamportsEst.toString(),
      display: solDisplay(q.lamportsEst),
      maxLamports: q.maxLamports.toString(),
    },
    slippageBps: q.slippageBps,
    prices: {
      solUsd: priceDisplay(prices.solUsd),
      btcUsd: priceDisplay(prices.btcUsd),
      usdMyr: prices.usdMyr,
      oracleUpdatedAt: prices.oracleUpdatedAt,
    },
  };
}
