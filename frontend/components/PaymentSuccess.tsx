"use client";
import Link from "next/link";
import { useState } from "react";
import { Bitcoin, Check, Copy, ExternalLink, Plus, Store } from "lucide-react";
import type { InvoiceView } from "@/lib/api";
import { clusterLabel, explorerAddressUrl, explorerTxUrl, formatDayTime, shortKey } from "@/lib/format";
import Disclosure from "./Disclosure";
import { MERCHANT_NAME } from "./InvoiceList";
import { StatusChip } from "./Status";
import { btn, Chip, Money } from "./ui";

/** Payment-success screen, matching design/stitch/success.html. */
export default function PaymentSuccess({
  invoice,
  signature,
  cluster,
}: {
  invoice: InvoiceView;
  /** Known only when this browser sent the payment; otherwise the invoice account is linked. */
  signature: string | null;
  cluster: string | null;
}) {
  const [copied, setCopied] = useState(false);
  const copyRef = async () => {
    try {
      await navigator.clipboard.writeText(invoice.reference);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-[480px] flex-col items-center py-space-xl text-center">
      <div className="relative mb-space-xl flex items-center justify-center">
        <div className="absolute h-32 w-32 animate-pulse rounded-full bg-secondary-container/40 blur-xl" aria-hidden />
        <div className="relative flex h-24 w-24 items-center justify-center rounded-full bg-secondary-container shadow-md">
          <Check size={44} strokeWidth={2.25} className="text-primary-container" aria-hidden />
        </div>
      </div>

      <div className="mb-space-lg flex flex-col items-center gap-space-xs">
        <span className="text-label-sm uppercase tracking-widest text-on-surface-variant">Instant Settlement</span>
        <h1 className="font-display text-display-lg text-primary">
          Payment <span className="italic">received</span>
        </h1>
      </div>

      <div className="mb-space-xl flex flex-col items-center gap-space-sm">
        <div className="flex items-center justify-center gap-space-sm">
          <Money sen={invoice.myrSen} className="text-numeral-lg tracking-tight text-primary" />
          <Chip>{clusterLabel(cluster)}</Chip>
        </div>
        <div className="inline-flex items-center gap-space-xs rounded-full bg-surface-container px-space-md py-space-xs text-label-md text-on-surface-variant tabular-nums">
          <Bitcoin size={16} strokeWidth={1.75} className="text-secondary" aria-hidden />
          <span>{invoice.btcDisplay} test BTC</span>
        </div>
      </div>

      <div className="mb-space-xl flex w-full flex-col gap-space-md rounded-md bg-surface-container-lowest p-space-lg text-left shadow-sm">
        <div className="flex items-center justify-between gap-gutter">
          <div className="flex min-w-0 items-center gap-space-sm">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-surface-container-low">
              <Store size={20} strokeWidth={1.5} className="text-primary-container" aria-hidden />
            </div>
            <div className="flex min-w-0 flex-col">
              <span className="truncate text-headline-sm text-on-surface">{MERCHANT_NAME}</span>
              <span className="text-label-md text-on-surface-variant">{formatDayTime(invoice.createdAt)}</span>
            </div>
          </div>
          <StatusChip status="Paid" />
        </div>
        <div className="h-px w-full bg-surface-container" />
        <div className="flex flex-col gap-space-sm">
          <div className="flex items-center justify-between gap-gutter">
            <span className="text-label-md text-on-surface-variant">Reference</span>
            <button
              type="button"
              onClick={copyRef}
              title={invoice.reference}
              className="inline-flex items-center gap-space-xs text-label-md text-on-surface transition-colors hover:text-primary-container cursor-pointer"
            >
              <span className="tabular-nums">{shortKey(invoice.reference, 6)}</span>
              <Copy size={15} strokeWidth={1.75} className="text-on-surface-variant" aria-hidden />
              <span className="sr-only">Copy reference</span>
            </button>
          </div>
          <div className="flex items-center justify-between gap-gutter">
            <span className="text-label-md text-on-surface-variant">Method</span>
            <span className="text-label-md text-on-surface">Paid in SOL · Settled in BTC</span>
          </div>
        </div>
      </div>

      <div className="flex w-full flex-col items-center gap-space-lg">
        <a
          href={signature ? explorerTxUrl(signature, cluster) : explorerAddressUrl(invoice.pda, cluster)}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-space-xs text-label-lg text-primary-container transition-colors hover:text-primary"
        >
          <span>{signature ? "View transaction on Solana Explorer" : "View invoice on Solana Explorer"}</span>
          <ExternalLink size={18} strokeWidth={1.75} aria-hidden />
        </a>
        <Link href="/" className={`${btn.primary} w-full shadow-sm`}>
          <Plus size={20} strokeWidth={1.75} aria-hidden />
          <span>New sale</span>
        </Link>
      </div>

      <div
        aria-live="polite"
        className={`mt-space-md rounded-full bg-inverse-surface px-space-md py-space-xs text-label-sm text-inverse-on-surface transition-opacity duration-300 ${copied ? "opacity-100" : "pointer-events-none opacity-0"}`}
      >
        Reference copied to clipboard
      </div>
      <div className="mt-space-md w-full text-left">
        <Disclosure />
      </div>
    </div>
  );
}
