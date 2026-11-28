"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ArrowRight, Inbox, QrCode } from "lucide-react";
import { apiFetch, type InvoiceStatus, type InvoiceView, type TxResponse } from "@/lib/api";
import { describeError, type DescribedError } from "@/lib/errors";
import { formatRelative, isToday, shortKey } from "@/lib/format";
import { signAndSubmit, type SignFn } from "@/lib/tx";
import { useNowSecs } from "./Countdown";
import ErrorBanner from "./ErrorBanner";
import { useBackendInfo } from "./Providers";
import { StatusChip, StatusIcon } from "./Status";
import { btn, Card, Chip, Money, Spinner, StateBlock } from "./ui";

/** Shop name placeholder: there is no on-chain shop name (binding decision 2). */
export const MERCHANT_NAME = "Merchant Name";
const RECENT_LIMIT = 6;
const FILTERS: ("All" | InvoiceStatus)[] = ["All", "Pending", "Paid", "Expired", "Cancelled"];

type Props = {
  owner: string;
  signTransaction: SignFn;
  refreshToken: number;
  /** "recent": today's invoices on the Overview. "full": every invoice with status filters. */
  variant: "recent" | "full";
};

export default function InvoiceList({ owner, signTransaction, refreshToken, variant }: Props) {
  const now = useNowSecs();
  const { cluster } = useBackendInfo();
  const [invoices, setInvoices] = useState<InvoiceView[] | null>(null);
  const [error, setError] = useState<DescribedError | null>(null);
  const [cancelling, setCancelling] = useState<{ pda: string; signed: boolean } | null>(null);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("All");
  const [tick, setTick] = useState(0);
  const refresh = useCallback(() => setTick((t) => t + 1), []);

  useEffect(() => {
    let live = true;
    apiFetch<{ invoices: InvoiceView[] }>(`/invoices?merchant=${owner}`)
      .then((r) => {
        if (!live) return;
        setInvoices(r.invoices);
        setError(null);
      })
      .catch((err) => {
        if (live) setError(describeError(err, cluster));
      });
    return () => {
      live = false;
    };
  }, [owner, refreshToken, tick, cluster]);

  useEffect(() => {
    const id = setInterval(refresh, 10_000);
    return () => clearInterval(id);
  }, [refresh]);

  const cancel = async (pda: string) => {
    setCancelling({ pda, signed: false });
    setError(null);
    try {
      const { transaction } = await apiFetch<TxResponse>(`/invoices/${pda}/cancel-tx`, {
        method: "POST",
        body: JSON.stringify({ merchant: owner }),
      });
      await signAndSubmit(transaction, signTransaction, () => setCancelling({ pda, signed: true }));
    } catch (err) {
      setError(describeError(err, cluster));
    } finally {
      setCancelling(null);
      refresh();
    }
  };

  const all = invoices ?? [];
  const rows =
    variant === "recent"
      ? all.filter((i) => isToday(i.createdAt)).slice(0, RECENT_LIMIT)
      : filter === "All"
        ? all
        : all.filter((i) => i.status === filter);
  const count = (f: (typeof FILTERS)[number]) => (f === "All" ? all.length : all.filter((i) => i.status === f).length);

  return (
    <Card className="flex flex-col gap-space-md">
      <div className="flex items-start justify-between gap-space-md">
        <div>
          <h2 className="text-headline-md text-on-surface">{variant === "recent" ? "Invoices" : "All invoices"}</h2>
          <p className="mt-0.5 text-label-md text-mauve">
            {MERCHANT_NAME} · {variant === "recent" ? "Today" : `${all.length} total`}
          </p>
        </div>
        <Chip tone="lime">
          <span className="h-1.5 w-1.5 rounded-full bg-secondary" aria-hidden />
          Live Sync
        </Chip>
      </div>

      {variant === "full" && (
        <div className="flex flex-wrap gap-space-sm" role="tablist" aria-label="Filter by status">
          {FILTERS.map((f) => (
            <button
              key={f}
              type="button"
              role="tab"
              aria-selected={filter === f}
              onClick={() => setFilter(f)}
              className={`${btn.small} ${filter === f ? "bg-primary-container text-on-primary" : "bg-surface-container-low text-on-surface-variant hover:bg-surface-container"}`}
            >
              {f}
              <span className={`tabular-nums ${filter === f ? "text-on-primary-container" : "text-mauve"}`}>{count(f)}</span>
            </button>
          ))}
        </div>
      )}

      <ErrorBanner error={error} onRetry={refresh} />

      {invoices === null && !error && (
        <div className="flex items-center justify-center gap-space-sm py-10 text-on-surface-variant">
          <Spinner /> Loading invoices…
        </div>
      )}

      {invoices !== null && rows.length === 0 && (
        <StateBlock
          icon={Inbox}
          title={variant === "recent" || filter === "All" ? "No invoices yet" : `No ${filter.toLowerCase()} invoices`}
          action={
            variant === "recent" && all.length > 0 ? (
              <Link href="/transactions" className={btn.secondary}>
                View all transactions
              </Link>
            ) : undefined
          }
        >
          {variant === "recent"
            ? all.length > 0
              ? "Nothing today. Earlier invoices are under Transactions."
              : "Enter an amount and tap Create QR to start your first sale."
            : "Invoices you create appear here with their live status."}
        </StateBlock>
      )}

      {rows.length > 0 && (
        <ul className="flex flex-col gap-space-sm">
          {rows.map((inv) => (
            <li key={inv.pda} className="flex items-center gap-2.5 rounded-lg bg-surface-container-low p-3">
              <StatusIcon status={inv.status} />
              <div className="min-w-[88px] flex-1">
                <p className="whitespace-nowrap text-label-lg text-on-surface tabular-nums" title={inv.reference}>
                  {shortKey(inv.reference)}
                </p>
                <p className="text-label-md text-mauve">{formatRelative(inv.createdAt, now)}</p>
              </div>
              <div className="whitespace-nowrap text-right">
                <Money sen={inv.myrSen} className="text-body-lg font-bold text-on-surface" />
                <p className="text-label-md text-on-surface-variant tabular-nums">{inv.btcDisplay} BTC</p>
              </div>
              <div className="flex w-[72px] shrink-0 justify-center">
                <StatusChip status={inv.status} />
              </div>
              <div className="flex w-[146px] shrink-0 items-center gap-2.5">
                <Link href={`/checkout/${inv.pda}`} className={`${btn.small} bg-primary-container px-3! text-on-primary hover:bg-primary`}>
                  <QrCode size={14} strokeWidth={1.75} aria-hidden />
                  Open QR
                </Link>
                {inv.status === "Pending" && (
                  <button
                    type="button"
                    disabled={cancelling !== null}
                    onClick={() => cancel(inv.pda)}
                    className="text-label-md text-rose hover:underline disabled:opacity-50 cursor-pointer"
                  >
                    {cancelling?.pda === inv.pda ? (cancelling.signed ? "Cancelling…" : "Approve…") : "Cancel"}
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      {variant === "recent" && rows.length > 0 && (
        <Link href="/transactions" className="inline-flex items-center gap-space-xs self-start text-label-lg text-plum hover:underline">
          View all transactions
          <ArrowRight size={16} strokeWidth={1.75} aria-hidden />
        </Link>
      )}
    </Card>
  );
}
