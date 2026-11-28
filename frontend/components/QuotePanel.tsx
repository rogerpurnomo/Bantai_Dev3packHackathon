"use client";

import { useEffect, useState } from "react";
import { apiFetch, type QuoteResponse } from "@/lib/api";
import { isAbort, toUserMessage } from "@/lib/errors";
import { formatSlippage, myrHint } from "@/lib/format";
import ErrorAlert from "./ErrorAlert";

type Props = { onCreate: (myr: string) => Promise<void>; busy: boolean };

export default function QuotePanel({ onCreate, busy }: Props) {
  const [myr, setMyr] = useState("20");
  const [quote, setQuote] = useState<QuoteResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const hint = myrHint(myr);
  const valid = myr !== "" && hint === null;

  useEffect(() => {
    if (!valid) return;
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const q = await apiFetch<QuoteResponse>(`/quote?myr=${encodeURIComponent(myr)}`, { signal: ctrl.signal });
        setQuote(q);
        setError(null);
      } catch (err) {
        if (isAbort(err)) return;
        setQuote(null);
        setError(toUserMessage(err));
      }
    }, 300);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [myr, valid]);

  const shown = valid && quote && quote.myr === Number(myr).toFixed(2) ? quote : null;

  return (
    <section className="rounded-2xl bg-white p-6 shadow-lg">
      <h2 className="mb-4 text-xl font-bold text-gray-900">New sale</h2>
      <label className="mb-1 block text-sm font-medium text-gray-700" htmlFor="myr">
        Amount (MYR)
      </label>
      <div className="mb-1 flex items-center gap-2">
        <span className="text-gray-500">RM</span>
        <input
          id="myr"
          inputMode="decimal"
          value={myr}
          onChange={(e) => setMyr(e.target.value.trim())}
          className="w-full rounded-lg border border-gray-300 px-3 py-2 text-gray-900 focus:border-primary-500 focus:outline-none"
        />
      </div>
      {hint && <p className="mb-2 text-sm text-red-600">{hint}</p>}

      <dl className="my-4 space-y-2 text-sm">
        <Row label="USD" value={shown ? `$${shown.usd}` : "…"} />
        <Row label="Merchant receives" value={shown ? `${shown.btc.display} test BTC` : "…"} />
        <Row label="Buyer pays (est.)" value={shown ? `≈${shown.sol.display} SOL` : "…"} />
        <Row label="Max slippage" value={shown ? formatSlippage(shown.slippageBps) : "…"} />
        {shown && (
          <p className="pt-1 text-xs text-gray-500">
            SOL ${shown.prices.solUsd} · BTC ${shown.prices.btcUsd} · USD/MYR {shown.prices.usdMyr} (fixed demo rate)
          </p>
        )}
      </dl>
      <ErrorAlert message={error} />
      <button
        type="button"
        disabled={!valid || busy}
        onClick={() => onCreate(myr)}
        className="mt-4 w-full rounded-lg bg-primary-500 px-4 py-3 font-medium text-white transition-colors hover:bg-primary-600 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {busy ? "Creating invoice…" : "Create invoice"}
      </button>
    </section>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between border-b border-gray-100 py-1">
      <dt className="text-gray-600">{label}</dt>
      <dd className="font-medium text-gray-900">{value}</dd>
    </div>
  );
}
