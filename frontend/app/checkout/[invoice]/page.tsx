"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import { useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import { ArrowLeft, Plus, ShieldCheck, Timer, Wallet, X } from "lucide-react";
import { ApiError, apiFetch, type InvoiceView, type TxResponse } from "@/lib/api";
import { describeError, type DescribedError } from "@/lib/errors";
import { clusterLabel, formatSlippage, formatSolEstimate, formatUsd } from "@/lib/format";
import { signAndSubmit } from "@/lib/tx";
import Countdown, { useNowSecs } from "@/components/Countdown";
import Disclosure from "@/components/Disclosure";
import ErrorBanner from "@/components/ErrorBanner";
import InvoiceQr from "@/components/InvoiceQr";
import { LoadingState } from "@/components/MerchantStates";
import PaymentSuccess from "@/components/PaymentSuccess";
import { useBackendInfo } from "@/components/Providers";
import type { TxPhase } from "@/components/useMerchant";
import { btn, Card, Chip, Money, Spinner, StateBlock } from "@/components/ui";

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
  const { setVisible } = useWalletModal();
  const { cluster } = useBackendInfo();
  const now = useNowSecs();
  const [invoice, setInvoice] = useState<InvoiceView | null>(null);
  const [loadError, setLoadError] = useState<{ error: DescribedError; final: boolean } | null>(null);
  const [payError, setPayError] = useState<DescribedError | null>(null);
  const [phase, setPhase] = useState<TxPhase>("idle");
  const [signature, setSignature] = useState<string | null>(null);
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
        // A bad or unknown address will not fix itself; other errors are retried.
        const final = err instanceof ApiError && (err.status === 400 || err.status === 404);
        setLoadError({ error: describeError(err, cluster), final });
        next = !final;
      }
      if (live && next) timer = setTimeout(tick, POLL_MS);
    };
    pollNow.current = () => void tick();
    tick();
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [pda, cluster]);

  const pay = useCallback(async () => {
    if (!publicKey) {
      setVisible(true);
      return;
    }
    setPhase("signing");
    setPayError(null);
    try {
      const { transaction } = await apiFetch<TxResponse & { message: string }>(`/pay/${pda}`, {
        method: "POST",
        body: JSON.stringify({ account: publicKey.toBase58() }),
      });
      const sig = await signAndSubmit(transaction, signTransaction, () => setPhase("submitting"));
      setSignature(sig);
      pollNow.current();
    } catch (err) {
      setPayError(describeError(err, cluster));
    } finally {
      setPhase("idle");
    }
  }, [pda, publicKey, signTransaction, setVisible, cluster]);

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

  if (invoice && shownStatus === "Paid") {
    return <PaymentSuccess invoice={invoice} signature={signature} cluster={cluster} />;
  }

  return (
    <div className="mx-auto flex w-full max-w-[480px] flex-col items-center gap-space-lg">
      {loadError && <div className="w-full"><ErrorBanner error={loadError.error} onRetry={loadError.final ? undefined : () => pollNow.current()} /></div>}

      {!invoice && !loadError && <LoadingState label="Loading invoice…" />}

      {!invoice && loadError?.final && (
        <Card className="w-full">
          <StateBlock
            icon={X}
            tone="rose"
            title="Invoice not found"
            action={
              <Link href="/" className={btn.primary}>
                Back to dashboard
              </Link>
            }
          >
            This link does not point to a Bantai invoice on {clusterLabel(cluster)}.
          </StateBlock>
        </Card>
      )}

      {invoice && shownStatus && (
        <>
          <StatusLine status={shownStatus} />

          {shownStatus === "Pending" ? (
            <Card className="flex w-full flex-col items-center gap-space-md p-space-xl text-center">
              <InvoiceQr solanaPayUrl={invoice.solanaPayUrl} invoicePda={invoice.pda} />
              <div className="mt-space-sm flex items-center gap-space-sm">
                <Money sen={invoice.myrSen} className="text-numeral-lg text-plum" />
                <Chip tone="lime">{clusterLabel(cluster)}</Chip>
              </div>
              <QuoteLine invoice={invoice} />
              <Countdown secondsLeft={secondsLeft} />
              <p className="flex items-center gap-space-xs text-label-md text-on-surface-variant">
                <ShieldCheck size={16} strokeWidth={1.75} className="text-secondary" aria-hidden />
                Slippage protection: {formatSlippage(invoice.slippageBps)}
              </p>
            </Card>
          ) : (
            <Card className="w-full">
              <StateBlock
                icon={shownStatus === "Expired" ? Timer : X}
                tone={shownStatus === "Expired" ? "grey" : "rose"}
                title={shownStatus === "Expired" ? "Invoice expired" : "Invoice cancelled"}
                action={
                  <Link href="/" className={btn.primary}>
                    <Plus size={18} strokeWidth={1.75} aria-hidden />
                    Create new QR
                  </Link>
                }
              >
                <p>
                  <Money sen={invoice.myrSen} className="font-bold text-on-surface" />{" "}
                  {shownStatus === "Expired"
                    ? "was not paid in time, so this QR can no longer be paid. Create a new QR for the sale."
                    : "was cancelled by the merchant. Nothing was charged."}
                </p>
              </StateBlock>
            </Card>
          )}

          {shownStatus === "Pending" && (
            <div className="flex w-full flex-col items-center gap-space-sm">
              <button type="button" disabled={phase !== "idle"} onClick={pay} className={`${btn.white} w-full`}>
                {phase !== "idle" ? <Spinner /> : <Wallet size={18} strokeWidth={1.75} aria-hidden />}
                {phase === "signing"
                  ? "Approve in your wallet…"
                  : phase === "submitting"
                    ? "Confirming payment…"
                    : "Pay with browser wallet"}
              </button>
              <p className="text-label-md text-on-surface-variant">
                Scan with Phantom or Solflare (set to {clusterLabel(cluster)})
              </p>
              <div className="w-full">
                <ErrorBanner error={payError} onRetry={pay} />
              </div>
            </div>
          )}

          <Link href="/" className="inline-flex items-center gap-space-xs text-label-lg text-plum hover:underline">
            <ArrowLeft size={16} strokeWidth={1.75} aria-hidden />
            Back to dashboard
          </Link>
        </>
      )}

      <Disclosure />
    </div>
  );
}

function StatusLine({ status }: { status: "Pending" | "Expired" | "Cancelled" | "Paid" }) {
  const text = status === "Pending" ? "Waiting for payment" : status === "Expired" ? "Payment window closed" : "Invoice cancelled";
  const dot = status === "Pending" ? "bg-mauve animate-pulse" : status === "Expired" ? "bg-outline" : "bg-rose";
  return (
    <p className="flex items-center gap-space-sm text-label-lg text-on-surface" role="status">
      <span className={`h-2 w-2 rounded-full ${dot}`} aria-hidden />
      {text}
    </p>
  );
}

function QuoteLine({ invoice }: { invoice: InvoiceView }) {
  return (
    <p className="text-body-md text-on-surface-variant tabular-nums">
      ≈ {formatUsd(invoice.usdCents)} USD • {invoice.btcDisplay} test BTC • ~{formatSolEstimate(invoice.estimatedSol.display)} SOL
    </p>
  );
}
