"use client";

import { Info } from "lucide-react";
import { useBackendInfo } from "./Providers";
import { IconChip } from "./ui";

const SOURCE_NAMES: Record<string, string> = { coingecko: "CoinGecko", "pyth-hermes": "Pyth Hermes" };

export default function Disclosure() {
  const { cluster, priceSource } = useBackendInfo();
  const source = priceSource ? (SOURCE_NAMES[priceSource] ?? priceSource) : "a public price API";
  const network = cluster === "localnet" ? "local test validator" : "devnet";
  return (
    <aside className="flex gap-space-md rounded-card bg-surface-container-lowest/60 p-space-lg text-label-md text-on-surface-variant">
      <IconChip icon={Info} tone="lavender" />
      <div>
      <p className="mb-1 text-label-lg text-on-surface">What is mocked in this demo</p>
      <ul className="list-disc space-y-0.5 pl-4">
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
      </div>
    </aside>
  );
}
