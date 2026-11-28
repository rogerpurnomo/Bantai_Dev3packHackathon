import { PublicKey } from "@solana/web3.js";

const seed = (s: string) => Buffer.from(s);

export const merchantPda = (paymentId: PublicKey, owner: PublicKey) =>
  PublicKey.findProgramAddressSync([seed("merchant"), owner.toBuffer()], paymentId)[0];

export const invoicePda = (paymentId: PublicKey, merchant: PublicKey, reference: PublicKey) =>
  PublicKey.findProgramAddressSync([seed("invoice"), merchant.toBuffer(), reference.toBuffer()], paymentId)[0];

export const oraclePda = (mockSwapId: PublicKey) => PublicKey.findProgramAddressSync([seed("oracle")], mockSwapId)[0];

export const poolPda = (mockSwapId: PublicKey, mint: PublicKey) =>
  PublicKey.findProgramAddressSync([seed("pool"), mint.toBuffer()], mockSwapId)[0];

export const vaultPda = (mockSwapId: PublicKey, pool: PublicKey) =>
  PublicKey.findProgramAddressSync([seed("vault"), pool.toBuffer()], mockSwapId)[0];
