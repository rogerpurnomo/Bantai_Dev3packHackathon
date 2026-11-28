"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { apiFetch, type InvoiceView, type TxResponse } from "@/lib/api";
import { toUserMessage } from "@/lib/errors";
import { formatMyr, formatTime } from "@/lib/format";
import { signAndSubmit, type SignFn } from "@/lib/tx";
import ErrorAlert from "./ErrorAlert";

const STATUS_STYLE: Record<string, string> = {
  Pending: "bg-yellow-100 text-yellow-800",
  Paid: "bg-green-100 text-green-800",
  Cancelled: "bg-gray-100 text-gray-700",
  Expired: "bg-red-100 text-red-700",
};

type Props = { owner: string; signTransaction: SignFn; refreshToken: number };

export default function InvoiceList({ owner, signTransaction, refreshToken }: Props) {
  const [invoices, setInvoices] = useState<InvoiceView[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState<string | null>(null);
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
        if (live) setError(toUserMessage(err));
      });
    return () => {
      live = false;
    };
  }, [owner, refreshToken, tick]);

  useEffect(() => {
    const id = setInterval(refresh, 10_000);
    return () => clearInterval(id);
  }, [refresh]);

  const cancel = async (pda: string) => {
    setCancelling(pda);
    setError(null);
    try {
      const { transaction } = await apiFetch<TxResponse>(`/invoices/${pda}/cancel-tx`, {
        method: "POST",
        body: JSON.stringify({ merchant: owner }),
      });
      await signAndSubmit(transaction, signTransaction);
    } catch (err) {
      setError(toUserMessage(err));
    } finally {
      setCancelling(null);
      refresh();
    }
  };

  return (
    <section className="rounded-2xl bg-white p-6 shadow-lg">
      <h2 className="mb-4 text-xl font-bold text-gray-900">Invoices</h2>
      <ErrorAlert message={error} />
      {invoices === null && !error && <p className="text-sm text-gray-500">Loading…</p>}
      {invoices?.length === 0 && <p className="text-sm text-gray-500">No invoices yet.</p>}
      <ul className="divide-y divide-gray-100">
        {invoices?.map((inv) => (
          <li key={inv.pda} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
            <div>
              <div className="font-semibold text-gray-900">{formatMyr(inv.myrSen)}</div>
              <div className="text-xs text-gray-500">{formatTime(inv.createdAt)}</div>
            </div>
            <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_STYLE[inv.status] ?? ""}`}>
              {inv.status}
            </span>
            <div className="flex gap-2">
              <Link href={`/checkout/${inv.pda}`} className="rounded-lg border border-gray-300 px-3 py-1 text-gray-700 hover:bg-gray-50">
                Checkout
              </Link>
              {inv.status === "Pending" && (
                <button
                  type="button"
                  disabled={cancelling !== null}
                  onClick={() => cancel(inv.pda)}
                  className="rounded-lg border border-red-300 px-3 py-1 text-red-700 hover:bg-red-50 disabled:opacity-50"
                >
                  {cancelling === inv.pda ? "Cancelling…" : "Cancel"}
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
