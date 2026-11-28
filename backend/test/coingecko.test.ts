import { describe, expect, it } from "vitest";
import { PriceApiError, fetchCoinGeckoPrices, usdToExpo8 } from "../src/prices/coingecko";

const NOW = 1_800_000_000;
const fakeFetch = (body: unknown, status = 200) =>
  (async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;
const ok = { solana: { usd: 150.12345678, last_updated_at: NOW - 30 }, bitcoin: { usd: 90000, last_updated_at: NOW - 30 } };

describe("fetchCoinGeckoPrices", () => {
  it("converts USD floats to expo -8 integers", async () => {
    const p = await fetchCoinGeckoPrices("https://cg", { nowSecs: NOW, fetchImpl: fakeFetch(ok) });
    expect(p.solUsd).toBe(15012345678n);
    expect(p.btcUsd).toBe(9_000_000_000_000n);
    expect(usdToExpo8(59542.26112328936)).toBe(5954226112329n);
  });

  it("rejects a price that normalizes to 0 (same rule as DR-6)", async () => {
    const body = { ...ok, solana: { usd: 0.000000001, last_updated_at: NOW } };
    await expect(fetchCoinGeckoPrices("https://cg", { nowSecs: NOW, fetchImpl: fakeFetch(body) })).rejects.toBeInstanceOf(PriceApiError);
  });

  it("rejects missing coins, stale data, rate limits and bad numbers", async () => {
    const cases = [
      { bitcoin: ok.bitcoin },
      { ...ok, bitcoin: { usd: 90000, last_updated_at: NOW - 601 } },
      { ...ok, solana: { usd: -1, last_updated_at: NOW } },
      { ...ok, solana: { usd: "150", last_updated_at: NOW } },
    ];
    for (const body of cases) {
      await expect(fetchCoinGeckoPrices("https://cg", { nowSecs: NOW, fetchImpl: fakeFetch(body) })).rejects.toBeInstanceOf(PriceApiError);
    }
    await expect(fetchCoinGeckoPrices("https://cg", { nowSecs: NOW, fetchImpl: fakeFetch({}, 429) })).rejects.toThrow("HTTP 429");
  });
});
