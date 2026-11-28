"use client";
import { useWallet } from "@solana/wallet-adapter-react";
import { Globe } from "lucide-react";
import ConfigBanner from "./ConfigBanner";
import { useBackendInfo } from "./Providers";
import WakeHint from "./WakeHint";
import { Banner } from "./ui";

/** App-wide banners: missing config, backend cold start, wallet without devnet support. */
export default function GlobalBanners() {
  return (
    <div className="mb-space-lg flex flex-col gap-space-sm empty:hidden">
      <ConfigBanner />
      <WakeHint />
      <WalletNetworkBanner />
    </div>
  );
}

function WalletNetworkBanner() {
  const { wallet, connected } = useWallet();
  const { cluster } = useBackendInfo();
  // Wallet Standard wallets list the chains they support; flag one that cannot use devnet.
  const chains = (wallet?.adapter as { wallet?: { chains?: readonly string[] } } | undefined)?.wallet?.chains;
  if (!connected || cluster !== "devnet" || !chains || chains.includes("solana:devnet")) return null;
  return (
    <Banner tone="error" icon={Globe} title="Wrong network">
      {wallet?.adapter.name ?? "This wallet"} does not support Solana Devnet. Switch to a wallet set to Devnet (Phantom or
      Solflare developer settings).
    </Banner>
  );
}
