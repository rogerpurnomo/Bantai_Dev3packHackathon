"use client";

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { clusterApiUrl } from "@solana/web3.js";
import { ConnectionProvider, WalletProvider } from "@solana/wallet-adapter-react";
import { WalletModalProvider } from "@solana/wallet-adapter-react-ui";
import "@solana/wallet-adapter-react-ui/styles.css";
import { API_CONFIGURED, apiFetch, type Health } from "@/lib/api";
import { LOCALNET_RPC } from "@/lib/format";

type BackendInfo = { cluster: string | null; priceSource: string | null };
const BackendInfoContext = createContext<BackendInfo>({ cluster: null, priceSource: null });

/** Cluster and price source as reported by the backend's GET /health (null until known). */
export const useBackendInfo = () => useContext(BackendInfoContext);

export default function Providers({ children }: { children: ReactNode }) {
  const [info, setInfo] = useState<BackendInfo>({ cluster: null, priceSource: null });

  useEffect(() => {
    if (!API_CONFIGURED) return;
    let live = true;
    apiFetch<Health>("/health")
      .then((h) => {
        if (live) setInfo({ cluster: h.cluster, priceSource: h.priceSource ?? null });
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  // ConnectionProvider exists ONLY so WalletProvider can infer the cluster for
  // Wallet Standard / mobile wallets. The frontend never reads from or sends to
  // this endpoint: no component uses the connection hook and nothing creates a
  // Connection. All chain access goes through the backend (NEXT_PUBLIC_API_URL).
  const endpoint = useMemo(
    () => (info.cluster === "localnet" ? LOCALNET_RPC : clusterApiUrl("devnet")),
    [info.cluster],
  );

  return (
    <BackendInfoContext.Provider value={info}>
      <ConnectionProvider endpoint={endpoint}>
        <WalletProvider wallets={[]} autoConnect>
          <WalletModalProvider>{children}</WalletModalProvider>
        </WalletProvider>
      </ConnectionProvider>
    </BackendInfoContext.Provider>
  );
}
