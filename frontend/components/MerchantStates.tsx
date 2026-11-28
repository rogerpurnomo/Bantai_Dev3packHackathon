"use client";
import type { ReactNode } from "react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import { CircleAlert, Store, Wallet } from "lucide-react";
import type { DescribedError } from "@/lib/errors";
import { clusterLabel } from "@/lib/format";
import ErrorBanner from "./ErrorBanner";
import { useBackendInfo } from "./Providers";
import type { MerchantState, TxPhase } from "./useMerchant";
import { btn, Spinner, StateBlock } from "./ui";

export function ConnectWalletState({ title = "Connect your wallet", children }: { title?: string; children?: ReactNode }) {
  const { setVisible } = useWalletModal();
  return (
    <StateBlock
      icon={Wallet}
      tone="lavender"
      title={title}
      action={
        <button type="button" onClick={() => setVisible(true)} className={btn.primary}>
          <Wallet size={18} strokeWidth={1.75} aria-hidden />
          Connect wallet
        </button>
      }
    >
      {children ?? "Connect the merchant wallet (Phantom or Solflare, set to Devnet) to open your shop."}
    </StateBlock>
  );
}

export function RegisterShopState({
  phase,
  error,
  onRegister,
}: {
  phase: TxPhase;
  error: DescribedError | null;
  onRegister: () => void;
}) {
  const busy = phase !== "idle";
  const { cluster } = useBackendInfo();
  return (
    <div>
      <StateBlock
        icon={Store}
        tone="lime"
        title="Register your shop"
        action={
          <button type="button" disabled={busy} onClick={onRegister} className={btn.primary}>
            {busy ? <Spinner /> : <Store size={18} strokeWidth={1.75} aria-hidden />}
            {phase === "signing" ? "Approve in your wallet…" : phase === "submitting" ? "Registering…" : "Register shop"}
          </button>
        }
      >
        This wallet is not a Bantai merchant yet. Registering creates your merchant account on Solana {clusterLabel(cluster)} in one
        transaction that your wallet signs and pays a small rent for.
      </StateBlock>
      <ErrorBanner error={error} onRetry={onRegister} />
    </div>
  );
}

export function LoadingState({ label = "Loading your shop…" }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-space-sm py-16 text-body-md text-on-surface-variant">
      <Spinner />
      {label}
    </div>
  );
}

/** Renders the right edge state for a non-registered merchant, or null when registered. */
export function MerchantGate({
  state,
  registerPhase,
  registerError,
  onRegister,
  onRetry,
  connectHint,
}: {
  state: MerchantState;
  registerPhase: TxPhase;
  registerError: DescribedError | null;
  onRegister: () => void;
  onRetry: () => void;
  connectHint?: string;
}) {
  switch (state.kind) {
    case "disconnected":
      return <ConnectWalletState>{connectHint}</ConnectWalletState>;
    case "loading":
      return <LoadingState />;
    case "missing":
      return <RegisterShopState phase={registerPhase} error={registerError} onRegister={onRegister} />;
    case "error":
      return (
        <StateBlock
          icon={CircleAlert}
          tone="rose"
          title="Could not load your shop"
          action={
            <button type="button" onClick={onRetry} className={btn.secondary}>
              Try again
            </button>
          }
        >
          {state.message}
        </StateBlock>
      );
    default:
      return null;
  }
}
