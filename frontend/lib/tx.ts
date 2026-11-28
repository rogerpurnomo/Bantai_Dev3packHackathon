import { Transaction } from "@solana/web3.js";
import { apiFetch } from "./api";

export type SignFn = (<T extends Transaction>(tx: T) => Promise<T>) | undefined;

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function bytesToBase64(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

/**
 * Deserializes a backend-built transaction, has the wallet sign it, and hands
 * it back to the backend for submission. Fee payer and blockhash are never changed.
 * `onSigned` runs after the wallet approved, before the backend relays it.
 */
export async function signAndSubmit(b64: string, signTransaction: SignFn, onSigned?: () => void): Promise<string> {
  if (!signTransaction) throw new Error("This wallet cannot sign transactions");
  const tx = Transaction.from(base64ToBytes(b64));
  const signed = await signTransaction(tx);
  onSigned?.();
  const { signature } = await apiFetch<{ signature: string }>("/tx/submit", {
    method: "POST",
    body: JSON.stringify({ transaction: bytesToBase64(signed.serialize()) }),
  });
  return signature;
}
