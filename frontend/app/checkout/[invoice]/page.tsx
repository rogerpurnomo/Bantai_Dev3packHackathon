"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import { useWallet } from "@solana/wallet-adapter-react";
import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";
import { ApiError, apiFetch, type InvoiceView, type TxResponse } from "@/lib/api";
import { toUserMessage } from "@/lib/errors";
import { explorerAddressUrl, formatMyr, formatSlippage, formatUsd } from "@/lib/format";
import { signAndSubmit } from "@/lib/tx";
import ConfigBanner from "@/components/ConfigBanner";
import Countdown, { useNowSecs } from "@/components/Countdown";
import Disclosure from "@/components/Disclosure";
import ErrorAlert from "@/components/ErrorAlert";
import InvoiceQr from "@/components/InvoiceQr";
import { useBackendInfo } from "@/components/Providers";
import WakeHint from "@/components/WakeHint";

const POLL_MS = 2_500;
// DR-4: the backend reports "Expired" from its own clock. A payment can still
// land in the last seconds, so Expired is only terminal 60 s after expiresAt.
const EXPIRED_GRACE_SECS = 60;

function isTerminal(inv: InvoiceView): boolean {
  if (inv.status === "Paid" || inv.status === "Cancelled") return true;
  if (inv.status === "Expired") return Date.now() / 1000 >= inv.expiresAt + EXPIRED_GRACE_SECS;
  return false;
}

export default function CheckoutPage() {
  const params = useParams<{ invoice: string }>();
  const pda = params.invoice;
  const { publicKey, signTransaction } = useWallet();
  const { cluster } = useBackendInfo();
  const now = useNowSecs();
  const [invoice, setInvoice] = useState<InvoiceView | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [payError, setPayError] = useState<string | null>(null);
  const [paying, setPaying] = useState(false);
  const pollNow = useRef<() => void>(() => {});

  useEffect(() => {
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = async () => {
      clearTimeout(timer);
      let next = true;
      try {
        const inv = await apiFetch<InvoiceView>(`/invoices/${pda}`);
        if (!live) return;
        setInvoice(inv);
        setLoadError(null);
        next = !isTerminal(inv);
      } catch (err) {
        if (!live) return;
        setLoadError(toUserMessage(err));
        // A bad or unknown address will not fix itself; other errors are retried.
        next = !(err instanceof ApiError && (err.status === 400 || err.status === 404));
      }
      if (live && next) timer = setTimeout(tick, POLL_MS);
    };
    pollNow.current = () => void tick();
    tick();
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [pda]);

  const pay = useCallback(async () => {
    if (!publicKey) return;
    setPaying(true);
    setPayError(null);
    try {
      const { transaction } = await apiFetch<TxResponse & { message: string }>(`/pay/${pda}`, {
        method: "POST",
        body: JSON.stringify({ account: publicKey.toBase58() }),
      });
      await signAndSubmit(transaction, signTransaction);
      pollNow.current();
    } catch (err) {
      setPayError(toUserMessage(err));
    } finally {
      setPaying(false);
    }
  }, [pda, publicKey, signTransaction]);

  const secondsLeft = invoice ? invoice.expiresAt - now : 0;
  // Paid/Cancelled always win (a late poll can still flip an expired view to Paid).
  const shownStatus =
    invoice === null
      ? null
      : invoice.status === "Paid" || invoice.status === "Cancelled"
        ? invoice.status
        : invoice.status === "Expired" || secondsLeft <= 0
          ? "Expired"
          : "Pending";
  const payable = shownStatus === "Pending";

  return (
    <main className="mx-auto max-w-xl space-y-6 p-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-bold text-gray-900">Bantai checkout</h1>
        <WalletMultiButton />
      </header>
      <ConfigBanner />
      <WakeHint />
      <ErrorAlert message={loadError} />

      {invoice && (
        <section className="rounded-2xl bg-white p-6 shadow-lg">
          <div className="mb-4 flex items-center justify-between">
            <span className="text-3xl font-bold text-gray-900">{formatMyr(invoice.myrSen)}</span>
            <StatusBadge status={shownStatus ?? invoice.status} />
          </div>
          <dl className="mb-6 space-y-2 text-sm">
            <Row label="USD" value={formatUsd(invoice.usdCents)} />
            <Row label="Merchant receives" value={`${invoice.btcDisplay} test BTC`} />
            <Row label="You pay (est.)" value={`≈${invoice.estimatedSol.display} SOL`} />
            <Row label="Max slippage" value={formatSlippage(invoice.slippageBps)} />
          </dl>

          {payable && (
            <>
              <div className="mb-4 text-center">
                <Countdown secondsLeft={secondsLeft} />
              </div>
              <InvoiceQr solanaPayUrl={invoice.solanaPayUrl} invoicePda={invoice.pda} />
              <div className="mt-6 border-t border-gray-100 pt-6">
                {publicKey ? (
                  <button
                    type="button"
                    disabled={paying}
                    onClick={pay}
                    className="w-full rounded-lg bg-primary-500 px-4 py-3 font-medium text-white hover:bg-primary-600 disabled:opacity-50"
                  >
                    {paying ? "Waiting for wallet…" : "Pay with connected browser wallet"}
                  </button>
                ) : (
                  <p className="text-center text-sm text-gray-600">Or connect a browser wallet to pay from this page.</p>
                )}
                <div className="mt-3">
                  <ErrorAlert message={payError} />
                </div>
              </div>
            </>
          )}

          {shownStatus === "Expired" && (
            <p className="text-center text-gray-700">This invoice has expired. Ask the merchant for a new one.</p>
          )}
          {shownStatus === "Cancelled" && (
            <p className="text-center text-gray-700">The merchant cancelled this invoice.</p>
          )}
          {shownStatus === "Paid" && (
            <div className="text-center">
              <p className="mb-2 text-lg font-semibold text-green-700">Payment received</p>
              <a
                href={explorerAddressUrl(invoice.pda, cluster)}
                target="_blank"
                rel="noreferrer"
                className="text-sm text-primary-600 underline"
              >
                View invoice on Solana Explorer
              </a>
            </div>
          )}
        </section>
      )}
      {!invoice && !loadError && <p className="text-gray-600">Loading invoice…</p>}

      <Disclosure />
    </main>
  );
}

const STATUS_STYLE: Record<string, string> = {
  Pending: "bg-yellow-100 text-yellow-800",
  Paid: "bg-green-100 text-green-800",
  Cancelled: "bg-gray-100 text-gray-700",
  Expired: "bg-red-100 text-red-700",
};

function StatusBadge({ status }: { status: string }) {
  return <span className={`rounded-full px-3 py-1 text-sm font-medium ${STATUS_STYLE[status] ?? ""}`}>{status}</span>;
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between border-b border-gray-100 py-1">
      <dt className="text-gray-600">{label}</dt>
      <dd className="font-medium text-gray-900">{value}</dd>
    </div>
  );
}
