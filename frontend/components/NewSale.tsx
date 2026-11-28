"use client";
import { useCallback, useEffect, useState } from "react";
import { ArrowRight, Delete, QrCode, ShieldCheck } from "lucide-react";
import { apiFetch, type QuoteResponse } from "@/lib/api";
import { describeError, isAbort, type DescribedError } from "@/lib/errors";
import { clusterLabel, formatRelative, formatSlippage, formatSolEstimate, myrHint } from "@/lib/format";
import { useNowSecs } from "./Countdown";
import ErrorBanner from "./ErrorBanner";
import { useBackendInfo } from "./Providers";
import type { TxPhase } from "./useMerchant";
import { btn, Card, Chip, Spinner } from "./ui";

const SOURCE_NAMES: Record<string, string> = { coingecko: "CoinGecko", "pyth-hermes": "Pyth Hermes" };
const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "back"] as const;
// Up to 5 integer digits and 2 decimals while typing (same limits as the backend).
const TYPING_RE = /^\d{0,5}(\.\d{0,2})?$/;

type Props = { onCreate: (myr: string) => Promise<void>; phase: TxPhase; error: DescribedError | null };

export default function NewSale({ onCreate, phase, error }: Props) {
  const { cluster, priceSource } = useBackendInfo();
  const now = useNowSecs();
  const [myr, setMyr] = useState("20");
  const [quote, setQuote] = useState<QuoteResponse | null>(null);
  const [quoteError, setQuoteError] = useState<DescribedError | null>(null);
  const busy = phase !== "idle";
  const hint = myr === "" ? null : myrHint(myr.endsWith(".") ? myr.slice(0, -1) : myr);
  const valid = myr !== "" && !myr.endsWith(".") && hint === null;

  useEffect(() => {
    if (!valid) return;
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const q = await apiFetch<QuoteResponse>(`/quote?myr=${encodeURIComponent(myr)}`, { signal: ctrl.signal });
        setQuote(q);
        setQuoteError(null);
      } catch (err) {
        if (isAbort(err)) return;
        setQuote(null);
        setQuoteError(describeError(err, cluster));
      }
    }, 300);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [myr, valid, cluster]);

  const press = useCallback(
    (key: string) => {
      if (busy) return;
      setMyr((cur) => {
        if (key === "back") return cur.slice(0, -1);
        if (key === ".") return cur.includes(".") ? cur : (cur === "" ? "0" : cur) + ".";
        const next = cur === "0" ? key : cur + key;
        return TYPING_RE.test(next) ? next : cur;
      });
    },
    [busy],
  );

  const create = useCallback(() => {
    if (valid && !busy) void onCreate(myr);
  }, [valid, busy, onCreate, myr]);

  // Physical digit, "." and Backspace keys work like the keypad, except while a menu or dialog
  // (wallet menu, wallet modal) is open. There is no Enter shortcut: creating a QR asks the wallet to sign.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (document.querySelector('[role="menu"], [role="dialog"], [aria-modal="true"]')) return;
      if (/^[0-9.]$/.test(e.key)) press(e.key);
      else if (e.key === "Backspace") press("back");
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [press]);

  const [whole, frac = ""] = myr.split(".");
  const shown = valid && quote && quote.myr === Number(myr).toFixed(2) ? quote : null;
  const source = priceSource ? (SOURCE_NAMES[priceSource] ?? priceSource) : "a public price API";

  return (
    <Card className="flex flex-col gap-space-md">
      <div className="flex items-center justify-between">
        <h2 className="text-headline-md text-on-surface">New sale</h2>
        <Chip>{clusterLabel(cluster)}</Chip>
      </div>

      <div className="rounded-lg bg-surface-container-low px-space-lg py-space-md">
        <div className="flex items-end justify-between gap-space-md">
          <span className="pb-2 text-label-sm uppercase tracking-widest text-on-surface-variant">Amount to charge</span>
          <output aria-live="polite" aria-label="Amount to charge" className="text-right text-plum tabular-nums">
            <span className="mr-2 text-numeral-md">RM</span>
            <span className="text-numeral-xl">{Number(whole || "0").toLocaleString("en-MY")}</span>
            <span className="text-numeral-md font-normal text-on-surface-variant">.{frac.padEnd(2, "0")}</span>
          </output>
        </div>
        {hint && <p className="mt-1 text-right text-label-md text-rose">{hint}</p>}
      </div>

      <div className="grid grid-cols-3 gap-space-sm" role="group" aria-label="Amount keypad">
        {KEYS.map((k) => (
          <button
            key={k}
            type="button"
            disabled={busy}
            onClick={() => press(k)}
            aria-label={k === "back" ? "Backspace" : k === "." ? "Decimal point" : k}
            className="flex h-14 items-center justify-center rounded-lg bg-surface-container-low text-headline-md text-plum tabular-nums transition-colors hover:bg-surface-container active:bg-surface-container-high disabled:opacity-50 cursor-pointer"
          >
            {k === "back" ? <Delete size={22} strokeWidth={1.5} aria-hidden /> : k}
          </button>
        ))}
      </div>

      <div className="flex items-stretch gap-1.5" aria-label="Conversion">
        <Conv label="RM" value={valid ? Number(myr).toFixed(2) : "…"} />
        <Arrow />
        <Conv label="USD" value={shown ? `$${shown.usd}` : "…"} />
        <Arrow />
        <Conv label="BTC" value={shown ? shown.btc.display : "…"} />
        <Arrow />
        <Conv label="est. SOL" value={shown ? formatSolEstimate(shown.sol.display) : "…"} />
      </div>

      <div className="flex flex-col gap-1 text-label-md text-on-surface-variant">
        <p className="flex items-center gap-space-xs text-on-surface">
          <ShieldCheck size={16} strokeWidth={1.75} className="text-secondary" aria-hidden />
          Slippage protection: {shown ? formatSlippage(shown.slippageBps) : "…"}
        </p>
        <p>
          Prices from {source}
          {shown ? `, updated ${formatRelative(shown.prices.oracleUpdatedAt, now)}` : ""}. USD/MYR
          {shown ? ` ${shown.prices.usdMyr}` : ""} is a fixed demo rate; BTC is a test token.
        </p>
      </div>

      <ErrorBanner error={quoteError} />
      <ErrorBanner error={error} onRetry={create} />

      <button type="button" disabled={!valid || busy} onClick={create} className={`${btn.primary} w-full`}>
        {busy ? <Spinner /> : <QrCode size={20} strokeWidth={1.75} aria-hidden />}
        {phase === "signing" ? "Approve in your wallet…" : phase === "submitting" ? "Creating invoice…" : "Create QR"}
      </button>
    </Card>
  );
}

function Conv({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 flex-1 rounded-md bg-surface-container-low px-2 py-2 text-center">
      <div className="text-label-sm uppercase text-on-surface-variant">{label}</div>
      <div className="truncate text-label-lg text-on-surface tabular-nums" title={value}>
        {value}
      </div>
    </div>
  );
}

function Arrow() {
  return <ArrowRight size={14} strokeWidth={1.75} className="shrink-0 self-center text-mauve" aria-hidden />;
}
