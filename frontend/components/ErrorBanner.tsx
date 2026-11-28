import { CircleAlert, CloudOff, Globe, Wallet, CircleX } from "lucide-react";
import type { DescribedError, ErrorKind } from "@/lib/errors";
import { Banner, btn, type Icon } from "./ui";

const ICON: Record<ErrorKind, Icon> = {
  rejected: CircleX,
  insufficientSol: Wallet,
  wrongNetwork: Globe,
  offline: CloudOff,
  other: CircleAlert,
};

/** Error and edge-state banner (rejected, not enough SOL, wrong network, offline, other). */
export default function ErrorBanner({ error, onRetry }: { error: DescribedError | null; onRetry?: () => void }) {
  if (!error) return null;
  const action =
    error.kind === "insufficientSol" ? (
      <a href="https://faucet.solana.com" target="_blank" rel="noreferrer" className={`${btn.small} bg-primary-container text-on-primary hover:bg-primary`}>
        Get devnet SOL
      </a>
    ) : onRetry ? (
      <button type="button" onClick={onRetry} className={`${btn.small} bg-canvas text-plum hover:bg-surface-container`}>
        Try again
      </button>
    ) : undefined;
  return (
    <Banner tone={error.kind === "rejected" ? "info" : "error"} icon={ICON[error.kind]} title={error.title} action={action}>
      {error.message}
    </Banner>
  );
}
