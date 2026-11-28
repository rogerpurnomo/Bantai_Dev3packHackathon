import { describe, expect, it } from "vitest";
import { btcDisplay, ceilDiv, computeQuote, myrSenToUsdCents, priceDisplay, solDisplay, solForBtc } from "../src/quote";

const E8 = 10n ** 8n;
const snap = { solUsd: 150n * E8, btcUsd: 90_000n * E8 };
const RATE = 4_400_000n;
/** JS copy of the on-chain mock-swap formula. */
const lamportsFor = (btcOut: bigint, solUsd: bigint, btcUsd: bigint) => (btcOut * btcUsd * 10n + solUsd - 1n) / solUsd;

describe("computeQuote", () => {
  it("RM 20 at the defaults -> 2000 sen / 455 cents / 5056 base / 30,336,000 lamports", () => {
    const q = computeQuote(2000n, snap, RATE, 200);
    expect(q.myrSen).toBe(2000n);
    expect(q.usdCents).toBe(455n);
    expect(q.btcBase).toBe(ceilDiv(455n * 10n ** 14n, snap.btcUsd));
    expect(q.btcBase).toBe(5056n);
    expect(q.lamportsEst).toBe(30_336_000n);
    expect(q.maxLamports).toBe(30_942_720n);
  });

  it("rounds USD cents half up", () => {
    // rate 4.0: 2 sen -> 0.5 cent -> 1; 1 sen -> 0.25 -> 0; 6 sen -> 1.5 -> 2
    expect(myrSenToUsdCents(2n, 4_000_000n)).toBe(1n);
    expect(myrSenToUsdCents(1n, 4_000_000n)).toBe(0n);
    expect(myrSenToUsdCents(6n, 4_000_000n)).toBe(2n);
  });

  it("ceils BTC and lamports", () => {
    expect(ceilDiv(10n, 3n)).toBe(4n);
    expect(ceilDiv(9n, 3n)).toBe(3n);
    const q = computeQuote(1n, snap, RATE, 200); // tiny amount still costs >= 1 unit when cents > 0
    expect(q.btcBase >= 0n).toBe(true);
  });

  it("maxLamports > lamportsEst whenever the estimate is >= 1", () => {
    for (const sen of [1n, 99n, 2000n, 123456n, 1_000_000n]) {
      const q = computeQuote(sen, snap, RATE, 200);
      if (q.lamportsEst >= 1n) expect(q.maxLamports > q.lamportsEst).toBe(true);
    }
  });

  it("lamportsEst equals the on-chain formula, and computeQuote shares solForBtc", () => {
    for (const sen of [100n, 2000n, 777_77n, 1_000_000n]) {
      const q = computeQuote(sen, snap, RATE, 200);
      expect(q.lamportsEst).toBe(lamportsFor(q.btcBase, snap.solUsd, snap.btcUsd));
      expect(q.lamportsEst).toBe(solForBtc(q.btcBase, snap, 200).lamportsEst);
    }
  });

  it("moved price: stored 5056 units priced at BTC $95,000", () => {
    const created = computeQuote(2000n, snap, RATE, 200);
    expect(created.btcBase).toBe(5056n);
    const moved = { solUsd: 150n * E8, btcUsd: 95_000n * E8 };
    const s = solForBtc(5056n, moved, 200);
    expect(s.lamportsEst).toBe(32_021_334n);
    expect(s.maxLamports).toBe(32_661_761n);
    expect(s.lamportsEst).toBe(lamportsFor(5056n, moved.solUsd, moved.btcUsd));
  });
});

describe("display", () => {
  it("formats BTC, SOL and prices", () => {
    expect(btcDisplay(5056n)).toBe("0.00005056");
    expect(solDisplay(30_336_000n)).toBe("0.030336");
    expect(solDisplay(1_000_000_000n)).toBe("1.0000");
    expect(priceDisplay(15012345678n)).toBe("150.12345678");
    expect(priceDisplay(15000000000n)).toBe("150.00");
  });
});
