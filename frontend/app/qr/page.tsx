"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, QrCode } from "lucide-react";
import { apiFetch, type InvoiceView } from "@/lib/api";
import { describeError, type DescribedError } from "@/lib/errors";
import ErrorBanner from "@/components/ErrorBanner";
import { LoadingState, MerchantGate } from "@/components/MerchantStates";
import { useBackendInfo } from "@/components/Providers";
import { useMerchant } from "@/components/useMerchant";
import { btn, Card, StateBlock } from "@/components/ui";

/** QR Pay: opens the newest pending invoice's checkout, or shows "No active QR". */
export default function QrPayPage() {
  const router = useRouter();
  const m = useMerchant();
  const { cluster } = useBackendInfo();
  const owner = m.state.kind === "registered" ? m.owner : null;
  const [result, setResult] = useState<{ owner: string; none: boolean; error: DescribedError | null } | null>(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (!owner) return;
    let live = true;
    apiFetch<{ invoices: InvoiceView[] }>(`/invoices?merchant=${owner}`)
      .then((r) => {
        if (!live) return;
        const now = Date.now() / 1000;
        // Invoices are newest first; the first pending one that has not run out is the active QR.
        const active = r.invoices.find((i) => i.status === "Pending" && i.expiresAt > now);
        if (active) router.replace(`/checkout/${active.pda}`);
        else setResult({ owner, none: true, error: null });
      })
      .catch((err) => live && setResult({ owner, none: false, error: describeError(err, cluster) }));
    return () => {
      live = false;
    };
  }, [owner, retry, router, cluster]);

  const shown = result?.owner === owner ? result : null;

  return (
    <div className="mx-auto flex w-full max-w-[560px] flex-col gap-space-lg">
      {!owner ? (
        <Card>
          <MerchantGate
            state={m.state}
            registerPhase={m.registerPhase}
            registerError={m.registerError}
            onRegister={m.register}
            onRetry={m.retry}
            connectHint="Connect the merchant wallet to show its active payment QR."
          />
        </Card>
      ) : shown?.error ? (
        <ErrorBanner error={shown.error} onRetry={() => setRetry((n) => n + 1)} />
      ) : shown?.none ? (
        <Card>
          <StateBlock
            icon={QrCode}
            tone="lavender"
            title="No active QR"
            action={
              <Link href="/" className={btn.primary}>
                <Plus size={18} strokeWidth={1.75} aria-hidden />
                Create a QR
              </Link>
            }
          >
            There is no pending invoice right now. Start a new sale to show a payment QR here.
          </StateBlock>
        </Card>
      ) : (
        <LoadingState label="Finding your active QR…" />
      )}
    </div>
  );
}
