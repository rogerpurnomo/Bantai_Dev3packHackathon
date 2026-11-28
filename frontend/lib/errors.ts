import { ApiError } from "./api";
import { clusterLabel } from "./format";

const REJECT_RE = /reject|cancel|declin|denied/i;

function hasCode4001(v: unknown): boolean {
  if (!v || typeof v !== "object") return false;
  const o = v as { code?: unknown; error?: unknown };
  return o.code === 4001 || (o.error !== undefined && hasCode4001(o.error));
}

/** Wallet-adapter errors are named Wallet*; a user rejection mentions reject/cancel/decline/deny or carries code 4001. */
export function isWalletRejection(err: unknown): boolean {
  if (!(err instanceof Error) || !err.name.startsWith("Wallet")) return false;
  const cause = (err as { cause?: unknown; error?: unknown }).cause ?? (err as { error?: unknown }).error;
  const causeMsg = cause instanceof Error ? cause.message : typeof cause === "string" ? cause : "";
  return REJECT_RE.test(err.message) || REJECT_RE.test(causeMsg) || hasCode4001(err) || hasCode4001(cause);
}

export function toUserMessage(err: unknown): string {
  if (isWalletRejection(err)) return "Transaction cancelled";
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error && err.message) return err.message;
  return "Something went wrong. Please try again.";
}

export const isAbort = (err: unknown) => err instanceof DOMException && err.name === "AbortError";

export type ErrorKind = "rejected" | "insufficientSol" | "wrongNetwork" | "offline" | "other";
export type DescribedError = { kind: ErrorKind; title: string; message: string };

/** Maps an error to one of the designed edge states, using real backend codes only. */
export function describeError(err: unknown, cluster: string | null): DescribedError {
  const network = clusterLabel(cluster);
  if (isWalletRejection(err)) {
    return { kind: "rejected", title: "Transaction rejected", message: "You declined the request in your wallet. Nothing was sent." };
  }
  if (err instanceof ApiError) {
    if (err.code === "InsufficientFunds") {
      return {
        kind: "insufficientSol",
        title: "Not enough SOL",
        message: cluster === "localnet"
            ? "This wallet does not have enough SOL on the local test validator. Airdrop SOL to it (solana airdrop) and try again."
            : `This wallet does not have enough ${network} SOL for this transaction. Get free ${network} SOL at faucet.solana.com and try again.`,
      };
    }
    if (err.code === "BlockhashExpired") {
      return {
        kind: "wrongNetwork",
        title: "Wrong network or expired transaction",
        message: `The signed transaction was not valid on Solana ${network}. Set your wallet to ${network}, then try again.`,
      };
    }
    if (err.code === "Timeout" || err.code === "NetworkError") {
      return { kind: "offline", title: "Can't reach the Bantai server", message: err.message };
    }
  }
  return { kind: "other", title: "Something went wrong", message: toUserMessage(err) };
}
