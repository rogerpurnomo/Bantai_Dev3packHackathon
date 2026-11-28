"use client";
import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { Inbox } from "lucide-react";
import { apiFetch, type TxResponse } from "@/lib/api";
import { describeError, type DescribedError } from "@/lib/errors";
import { signAndSubmit } from "@/lib/tx";
import Disclosure from "@/components/Disclosure";
import InvoiceList, { MERCHANT_NAME } from "@/components/InvoiceList";
import { MerchantGate } from "@/components/MerchantStates";
import NewSale from "@/components/NewSale";
import { useBackendInfo } from "@/components/Providers";
import { useMerchant, type TxPhase } from "@/components/useMerchant";
import { Card, StateBlock } from "@/components/ui";

export default function Overview() {
  const router = useRouter();
  const m = useMerchant();
  const { owner, signTransaction } = m;
  const { cluster } = useBackendInfo();
  const [phase, setPhase] = useState<TxPhase>("idle");
  const [createError, setCreateError] = useState<DescribedError | null>(null);
  const [invoiceRefresh, setInvoiceRefresh] = useState(0);

  const createInvoice = useCallback(
    async (myr: string) => {
      if (!owner) return;
      setPhase("signing");
      setCreateError(null);
      try {
        const { transaction, invoicePda } = await apiFetch<TxResponse & { invoicePda: string }>("/invoices/create-tx", {
          method: "POST",
          body: JSON.stringify({ merchant: owner, myrAmount: myr }),
        });
        await signAndSubmit(transaction, signTransaction, () => setPhase("submitting"));
        setInvoiceRefresh((n) => n + 1);
        router.push("/checkout/" + invoicePda);
      } catch (err) {
        setCreateError(describeError(err, cluster));
        setInvoiceRefresh((n) => n + 1);
      } finally {
        setPhase("idle");
      }
    },
    [owner, signTransaction, router, cluster],
  );

  const registered = m.state.kind === "registered";

  return (
    <div className="flex flex-col gap-space-lg">
      <div className="grid grid-cols-1 items-start gap-space-lg lg:grid-cols-2">
        {registered && owner ? (
          <>
            <NewSale onCreate={createInvoice} phase={phase} error={createError} />
            <InvoiceList owner={owner} signTransaction={signTransaction} refreshToken={invoiceRefresh} variant="recent" />
          </>
        ) : (
          <>
            <Card>
              <h2 className="text-headline-md text-on-surface">New sale</h2>
              <MerchantGate
                state={m.state}
                registerPhase={m.registerPhase}
                registerError={m.registerError}
                onRegister={m.register}
                onRetry={m.retry}
              />
            </Card>
            <Card>
              <h2 className="text-headline-md text-on-surface">Invoices</h2>
              <p className="mt-0.5 text-label-md text-mauve">{MERCHANT_NAME} · Today</p>
              <StateBlock icon={Inbox} title="No invoices to show">
                {m.state.kind === "missing"
                  ? "Register your shop to start creating QR invoices."
                  : m.state.kind === "disconnected"
                    ? "Your invoices appear here once your merchant wallet is connected."
                    : "Your invoices appear here once your shop has loaded."}
              </StateBlock>
            </Card>
          </>
        )}
      </div>
      <Disclosure />
    </div>
  );
}
