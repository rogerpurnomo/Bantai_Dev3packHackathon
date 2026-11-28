"use client";

import { useBackendInfo } from "./Providers";

const SOURCE_NAMES: Record<string, string> = { coingecko: "CoinGecko", "pyth-hermes": "Pyth Hermes" };

export default function Disclosure() {
  const { cluster, priceSource } = useBackendInfo();
  const source = priceSource ? (SOURCE_NAMES[priceSource] ?? priceSource) : "a public price API";
  const network = cluster === "localnet" ? "local test validator" : "devnet";
  return (
    <aside className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
      <p className="mb-2 font-semibold">Demo disclosure</p>
      <ul className="list-disc space-y-1 pl-5">
        <li>
          Solana devnet only: no real money moves.
          {cluster === "localnet" && " This instance is connected to a local test validator."}
        </li>
        <li>
          Crypto prices (SOL/USD, BTC/USD) come from {source}, synced to the {network} oracle by the backend.
        </li>
        <li>USD/MYR is a fixed demo rate, not a live exchange rate.</li>
        <li>The SOL to BTC swap is a mock pool, and &quot;BTC&quot; is a test token with no value.</li>
        <li>Cryptocurrencies are not legal tender in Malaysia (Bank Negara Malaysia).</li>
      </ul>
    </aside>
  );
}
