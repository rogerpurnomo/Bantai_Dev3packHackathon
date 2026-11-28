import { describe, expect, it } from "vitest";
import { HermesError, BTC_USD_FEED, SOL_USD_FEED, fetchHermesPrices, normalizeToExpo8 } from "../src/prices/hermes";

const NOW = 1_800_000_000;
const feed = (id: string, price: string, expo: number, publish_time = NOW - 5) => ({ id, price: { price, expo, publish_time } });
const fakeFetch = (body: unknown, status = 200, seen?: { headers?: unknown }) =>
  (async (_url: string, init?: { headers?: unknown }) => {
    if (seen) seen.headers = init?.headers;
    return new Response(JSON.stringify(body), { status });
  }) as unknown as typeof fetch;

describe("fetchHermesPrices", () => {
  it("normalizes to expo -8", async () => {
    const body = { parsed: [feed(SOL_USD_FEED, "15012345678", -8), feed(BTC_USD_FEED, "9000000000000", -8)] };
    const p = await fetchHermesPrices("https://h", { nowSecs: NOW, fetchImpl: fakeFetch(body) });
    expect(p.solUsd).toBe(15012345678n);
    expect(p.btcUsd).toBe(9000000000000n);
    expect(normalizeToExpo8(150n, 0)).toBe(15000000000n);
  });

  it("DR-6: expo -10 price '50' normalizes to 0 -> HermesError", async () => {
    const body = { parsed: [feed(SOL_USD_FEED, "50", -10), feed(BTC_USD_FEED, "9000000000000", -8)] };
    await expect(fetchHermesPrices("https://h", { nowSecs: NOW, fetchImpl: fakeFetch(body) })).rejects.toBeInstanceOf(HermesError);
  });

  it("rejects missing feeds, stale prices and HTTP errors", async () => {
    await expect(
      fetchHermesPrices("https://h", { nowSecs: NOW, fetchImpl: fakeFetch({ parsed: [feed(SOL_USD_FEED, "1", -8)] }) }),
    ).rejects.toBeInstanceOf(HermesError);
    const stale = { parsed: [feed(SOL_USD_FEED, "1500000000", -8, NOW - 301), feed(BTC_USD_FEED, "9000000000000", -8)] };
    await expect(fetchHermesPrices("https://h", { nowSecs: NOW, fetchImpl: fakeFetch(stale) })).rejects.toBeInstanceOf(HermesError);
    await expect(fetchHermesPrices("https://h", { nowSecs: NOW, fetchImpl: fakeFetch({}, 401) })).rejects.toThrow("HTTP 401");
  });

  it("sends PYTH_API_KEY as a Bearer header only when set", async () => {
    const body = { parsed: [feed(SOL_USD_FEED, "15000000000", -8), feed(BTC_USD_FEED, "9000000000000", -8)] };
    const seen: { headers?: unknown } = {};
    await fetchHermesPrices("https://h", { nowSecs: NOW, fetchImpl: fakeFetch(body, 200, seen), apiKey: "k" });
    expect(seen.headers).toEqual({ Authorization: "Bearer k" });
    await fetchHermesPrices("https://h", { nowSecs: NOW, fetchImpl: fakeFetch(body, 200, seen) });
    expect(seen.headers).toEqual({});
  });
});
