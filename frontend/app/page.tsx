"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useWallet } from "@solana/wallet-adapter-react";
import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";
import { ApiError, apiFetch, type MerchantResponse, type TxResponse } from "@/lib/api";
import { toUserMessage } from "@/lib/errors";
import { formatSlippage, shortKey } from "@/lib/format";
import { signAndSubmit } from "@/lib/tx";
import ConfigBanner from "@/components/ConfigBanner";
import Disclosure from "@/components/Disclosure";
import ErrorAlert from "@/components/ErrorAlert";
import InvoiceList from "@/components/InvoiceList";
import QuotePanel from "@/components/QuotePanel";
import WakeHint from "@/components/WakeHint";

type MerchantState =
  | { kind: "loading" }
  | { kind: "missing" }
  | { kind: "registered"; merchant: MerchantResponse }
  | { kind: "error"; message: string };

export default function Dashboard() {
  const router = useRouter();
  const { publicKey, signTransaction } = useWallet();
  const owner = publicKey?.toBase58() ?? null;
  const [loaded, setLoaded] = useState<{ owner: string; state: MerchantState } | null>(null);
  const [reload, setReload] = useState(0);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [invoiceRefresh, setInvoiceRefresh] = useState(0);

  useEffect(() => {
    if (!owner) return;
    let live = true;
    apiFetch<MerchantResponse>(`/merchants/${owner}`)
      .then((merchant) => live && setLoaded({ owner, state: { kind: "registered", merchant } }))
      .catch((err) => {
        if (!live) return;
        const state: MerchantState =
          err instanceof ApiError && err.status === 404
            ? { kind: "missing" }
            : { kind: "error", message: toUserMessage(err) };
        setLoaded({ owner, state });
      });
    return () => {
      live = false;
    };
  }, [owner, reload]);

  // A result for a previously connected wallet is treated as still loading.
  const merchantState: MerchantState | null = owner
    ? loaded?.owner === owner
      ? loaded.state
      : { kind: "loading" }
    : null;

  const register = useCallback(async () => {
    if (!owner) return;
    setBusy(true);
    setActionError(null);
    try {
      const { transaction } = await apiFetch<TxResponse>("/merchants/register-tx", {
        method: "POST",
        body: JSON.stringify({ merchant: owner }),
      });
      await signAndSubmit(transaction, signTransaction);
      setReload((n) => n + 1); // re-fetch the merchant, no page reload needed
    } catch (err) {
      setActionError(toUserMessage(err));
    } finally {
      setBusy(false);
    }
  }, [owner, signTransaction]);

  const createInvoice = useCallback(
    async (myr: string) => {
      if (!owner) return;
      setBusy(true);
      setActionError(null);
      try {
        const { transaction, invoicePda } = await apiFetch<TxResponse & { invoicePda: string }>("/invoices/create-tx", {
          method: "POST",
          body: JSON.stringify({ merchant: owner, myrAmount: myr }),
        });
        await signAndSubmit(transaction, signTransaction);
        setInvoiceRefresh((n) => n + 1);
        router.push("/checkout/" + invoicePda);
      } catch (err) {
        setActionError(toUserMessage(err));
        setInvoiceRefresh((n) => n + 1);
      } finally {
        setBusy(false);
      }
    },
    [owner, signTransaction, router],
  );

  return (
    <main className="mx-auto max-w-3xl space-y-6 p-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Bantai</h1>
          <p className="text-gray-600">Price in MYR, get paid in SOL, settle in test BTC</p>
        </div>
        <WalletMultiButton />
      </header>
      <ConfigBanner />
      <WakeHint />
      <ErrorAlert message={actionError} />

      {!owner && (
        <section className="rounded-2xl bg-white p-6 text-center shadow-lg">
          <p className="text-gray-700">Connect your wallet to open the merchant dashboard.</p>
        </section>
      )}

      {merchantState?.kind === "loading" && <p className="text-gray-600">Loading merchant…</p>}
      {merchantState?.kind === "error" && <ErrorAlert message={merchantState.message} />}

      {merchantState?.kind === "missing" && (
        <section className="rounded-2xl bg-white p-6 shadow-lg">
          <h2 className="mb-2 text-xl font-bold text-gray-900">Not registered yet</h2>
          <p className="mb-4 text-gray-600">Register this wallet as a merchant to start creating invoices.</p>
          <button
            type="button"
            disabled={busy}
            onClick={register}
            className="rounded-lg bg-primary-500 px-4 py-3 font-medium text-white hover:bg-primary-600 disabled:opacity-50"
          >
            {busy ? "Registering…" : "Register as merchant"}
          </button>
        </section>
      )}

      {merchantState?.kind === "registered" && owner && (
        <>
          <p className="text-sm text-gray-600">
            Merchant {shortKey(merchantState.merchant.merchantPda)} · default slippage{" "}
            {formatSlippage(merchantState.merchant.defaultSlippageBps)}
          </p>
          <QuotePanel onCreate={createInvoice} busy={busy} />
          <InvoiceList owner={owner} signTransaction={signTransaction} refreshToken={invoiceRefresh} />
        </>
      )}

      <Disclosure />
    </main>
  );
}
