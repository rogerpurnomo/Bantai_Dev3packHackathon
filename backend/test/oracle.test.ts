import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { BN } from "@anchor-lang/core";
import { Keypair } from "@solana/web3.js";
import { HttpError } from "../src/errors";
import { setLogSink } from "../src/log";
import { OracleReader } from "../src/chain/oracle";
import { oraclePda } from "../src/chain/pdas";
import { PriceSync, type PriceFeed } from "../src/prices/sync";
import { FakeChain, FakeOracle, MOCK_SWAP_ID, NOW, programs, snapshot } from "./fakes";

let lines: { level: string; msg: string; [k: string]: unknown }[] = [];
beforeEach(() => {
  lines = [];
  setLogSink((_level, line) => lines.push(JSON.parse(line)));
});
afterEach(() => setLogSink());

const warns = (msg: string) => lines.filter((l) => l.level === "warn" && l.msg === msg);

async function oracleBytes(expo: number, authority = Keypair.generate().publicKey) {
  return programs.mockSwap.coder.accounts.encode("oracle", {
    authority,
    solUsd: new BN(15_000_000_000),
    btcUsd: new BN("9000000000000"),
    expo,
    updatedAt: new BN(NOW - 10),
    maxAgeSecs: new BN(3600),
    bump: 255,
  });
}

describe("OracleReader", () => {
  it("decodes the oracle and caches it", async () => {
    const chain = new FakeChain();
    chain.set(oraclePda(MOCK_SWAP_ID), MOCK_SWAP_ID, await oracleBytes(-8));
    const r = new OracleReader(chain, programs.mockSwap, oraclePda(MOCK_SWAP_ID));
    const s = await r.get();
    expect(s.solUsd).toBe(15_000_000_000n);
    expect(s.updatedAt).toBe(NOW - 10);
    await r.get();
    expect(chain.calls.filter((c) => c.startsWith("getAccountInfo"))).toHaveLength(1);
  });

  it("expo -6 -> 500 OracleMisconfigured", async () => {
    const chain = new FakeChain();
    chain.set(oraclePda(MOCK_SWAP_ID), MOCK_SWAP_ID, await oracleBytes(-6));
    const r = new OracleReader(chain, programs.mockSwap, oraclePda(MOCK_SWAP_ID));
    const err = await r.get().catch((e) => e);
    expect(err).toBeInstanceOf(HttpError);
    expect(err).toMatchObject({ status: 500, code: "OracleMisconfigured" });
  });
});

function makeSync(opts: { authority?: Keypair | null; oracle?: FakeOracle; feed?: PriceFeed; chain?: FakeChain; now?: number } = {}) {
  const authority = opts.authority === undefined ? Keypair.generate() : opts.authority;
  const oracle = opts.oracle ?? new FakeOracle(snapshot({ authority: authority?.publicKey }));
  const chain = opts.chain ?? new FakeChain();
  const feed: PriceFeed = opts.feed ?? { name: "coingecko", fetch: async () => ({ solUsd: 151n * 10n ** 8n, btcUsd: 91_000n * 10n ** 8n }) };
  const sync = new PriceSync({
    chain,
    oracle,
    mockSwap: programs.mockSwap,
    oraclePda: oraclePda(MOCK_SWAP_ID),
    errorTables: programs.errorTables,
    authority,
    feed,
    intervalSecs: 45,
    onDemandRefreshSecs: 60,
    nowSecs: () => opts.now ?? NOW,
  });
  return { sync, oracle, chain, authority };
}

describe("PriceSync", () => {
  it("no key -> disabled; syncOnce throws PriceSyncDisabled", async () => {
    const { sync } = makeSync({ authority: null });
    expect(sync.status()).toBe("disabled");
    await expect(sync.syncOnce()).rejects.toMatchObject({ status: 503, code: "PriceSyncDisabled" });
  });

  it("RPC failure while pending keeps 'unverified'", async () => {
    const { sync, oracle } = makeSync();
    oracle.fail = true;
    oracle.peek = () => null;
    expect(sync.status()).toBe("unverified");
    await expect(sync.syncOnce()).rejects.toThrow();
    expect(sync.status()).toBe("unverified");
  });

  it("authority mismatch -> disabled with exactly one warn", async () => {
    const { sync } = makeSync({ oracle: new FakeOracle(snapshot()) });
    await expect(sync.syncOnce()).rejects.toMatchObject({ code: "PriceSyncDisabled" });
    await expect(sync.syncOnce()).rejects.toMatchObject({ code: "PriceSyncDisabled" });
    expect(sync.status()).toBe("disabled");
    expect(warns("oracle authority mismatch; price sync disabled")).toHaveLength(1);
  });

  it("match -> enabled; writes CoinGecko prices to the oracle and labels the source", async () => {
    const { sync, chain } = makeSync();
    const r = await sync.syncOnce();
    expect(sync.status()).toBe("enabled");
    expect(r).toMatchObject({ source: "coingecko", solUsd: "151.00", btcUsd: "91000.00" });
    expect(chain.sent).toHaveLength(1);
    expect(sync.lastSource()).toBe("coingecko");
  });

  it("is single-flight", async () => {
    let calls = 0;
    const { sync } = makeSync({
      feed: { name: "coingecko", fetch: async () => (calls++, { solUsd: 1n, btcUsd: 1n }) },
    });
    await Promise.all([sync.syncOnce(), sync.syncOnce(), sync.syncOnce()]);
    expect(calls).toBe(1);
  });

  it("price API failure -> fallback-last-value without writing while the oracle is fresh", async () => {
    const { sync, chain } = makeSync({
      feed: { name: "coingecko", fetch: async () => Promise.reject(new Error("HTTP 429")) },
    });
    const r = await sync.syncOnce();
    expect(r.source).toBe("fallback-last-value");
    expect(r.warning).toContain("CoinGecko unavailable");
    expect(r.solUsd).toBe("150.00");
    expect(chain.sent).toHaveLength(0);
    expect(warns("price api failed")).toHaveLength(1);
  });

  it("price API failure near max_age -> republishes the last good value", async () => {
    const authority = Keypair.generate();
    const oracle = new FakeOracle(snapshot({ authority: authority.publicKey, updatedAt: NOW - 3400 }));
    const { sync, chain } = makeSync({
      authority,
      oracle,
      feed: { name: "coingecko", fetch: async () => Promise.reject(new Error("down")) },
    });
    const r = await sync.syncOnce();
    expect(r.source).toBe("fallback-last-value");
    expect(r.signature).toBeDefined();
    expect(chain.sent).toHaveLength(1);
  });

  it("low authority balance -> one warn and exposed lamports", async () => {
    const chain = new FakeChain();
    chain.balance = 40_000_000;
    const { sync } = makeSync({ chain });
    await sync.syncOnce();
    await sync.syncOnce(); // within 10 minutes: no second balance read
    expect(warns("oracle authority balance low")).toHaveLength(1);
    expect(sync.authorityLamports()).toBe("40000000");
    expect(chain.calls.filter((c) => c === "getBalance")).toHaveLength(1);
  });

  it("a failing getBalance does not abort syncOnce", async () => {
    const chain = new FakeChain();
    chain.balanceFails = true;
    const { sync } = makeSync({ chain });
    await expect(sync.syncOnce()).resolves.toMatchObject({ source: "coingecko" });
    expect(sync.authorityLamports()).toBeNull();
  });

  it("ensureFresh blocking -> 503 OracleStale near max_age", async () => {
    const { sync } = makeSync({ authority: null, oracle: new FakeOracle(snapshot({ updatedAt: NOW - 3500 })) });
    await expect(sync.ensureFresh("blocking")).rejects.toMatchObject({ status: 503, code: "OracleStale" });
    await expect(sync.ensureFresh("background")).resolves.toBeDefined();
  });
});
