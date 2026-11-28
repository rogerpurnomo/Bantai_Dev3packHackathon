"use client";
import { useCallback, useEffect, useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { ApiError, apiFetch, type MerchantResponse, type TxResponse } from "@/lib/api";
import { describeError, toUserMessage, type DescribedError } from "@/lib/errors";
import { signAndSubmit } from "@/lib/tx";
import { useBackendInfo } from "./Providers";

export type MerchantState =
  | { kind: "disconnected" }
  | { kind: "loading" }
  | { kind: "missing" }
  | { kind: "registered"; merchant: MerchantResponse }
  | { kind: "error"; message: string };

export type TxPhase = "idle" | "signing" | "submitting";

/** Connected wallet's merchant account, plus the register action. */
export function useMerchant() {
  const { publicKey, signTransaction } = useWallet();
  const { cluster } = useBackendInfo();
  const owner = publicKey?.toBase58() ?? null;
  const [loaded, setLoaded] = useState<{ owner: string; state: MerchantState } | null>(null);
  const [reload, setReload] = useState(0);
  const [registerPhase, setRegisterPhase] = useState<TxPhase>("idle");
  const [registerError, setRegisterError] = useState<DescribedError | null>(null);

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
  const state: MerchantState = !owner
    ? { kind: "disconnected" }
    : loaded?.owner === owner
      ? loaded.state
      : { kind: "loading" };

  const register = useCallback(async () => {
    if (!owner) return;
    setRegisterPhase("signing");
    setRegisterError(null);
    try {
      const { transaction } = await apiFetch<TxResponse>("/merchants/register-tx", {
        method: "POST",
        body: JSON.stringify({ merchant: owner }),
      });
      await signAndSubmit(transaction, signTransaction, () => setRegisterPhase("submitting"));
      setReload((n) => n + 1); // re-fetch the merchant, no page reload needed
    } catch (err) {
      setRegisterError(describeError(err, cluster));
    } finally {
      setRegisterPhase("idle");
    }
  }, [owner, signTransaction, cluster]);

  const retry = useCallback(() => setReload((n) => n + 1), []);

  return { owner, signTransaction, state, register, registerPhase, registerError, retry };
}
