"use client";
import InvoiceList from "@/components/InvoiceList";
import { MerchantGate } from "@/components/MerchantStates";
import { useMerchant } from "@/components/useMerchant";
import { Card } from "@/components/ui";

export default function TransactionsPage() {
  const m = useMerchant();
  return (
    <div className="flex flex-col gap-space-lg">
      <div>
        <h1 className="font-display text-display-lg text-plum">
          Transactions
        </h1>
        <p className="mt-1 text-body-md text-on-surface-variant">Every invoice this shop created, newest first (up to 100).</p>
      </div>
      {m.state.kind === "registered" && m.owner ? (
        <InvoiceList owner={m.owner} signTransaction={m.signTransaction} refreshToken={0} variant="full" />
      ) : (
        <Card>
          <MerchantGate
            state={m.state}
            registerPhase={m.registerPhase}
            registerError={m.registerError}
            onRegister={m.register}
            onRetry={m.retry}
            connectHint="Connect the merchant wallet to see its invoices."
          />
        </Card>
      )}
    </div>
  );
}
