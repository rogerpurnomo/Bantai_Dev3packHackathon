// Unsigned legacy transactions for the wallet to sign (design §7.4).
// Every account is passed explicitly with accountsStrict.
import { BN } from "@anchor-lang/core";
import { PublicKey, SystemProgram, Transaction, TransactionInstruction } from "@solana/web3.js";
import {
  ASSOCIATED_TOKEN_PROGRAM_ID,
  TOKEN_PROGRAM_ID,
  createAssociatedTokenAccountIdempotentInstruction,
} from "@solana/spl-token";
import type { Deployments } from "../deployments";
import type { Chain, Programs } from "./context";
import { invoicePda, merchantPda } from "./pdas";

export const DEFAULT_MERCHANT_BPS = 200;
const bn = (v: bigint | number) => new BN(v.toString());

export type TxCtx = { chain: Chain; programs: Programs; deployments: Deployments };

export async function toBase64Tx(chain: Chain, feePayer: PublicKey, ixs: TransactionInstruction[]): Promise<string> {
  const { blockhash, lastValidBlockHeight } = await chain.getLatestBlockhash();
  const tx = new Transaction({ feePayer, blockhash, lastValidBlockHeight }).add(...ixs);
  return tx.serialize({ requireAllSignatures: false, verifySignatures: false }).toString("base64");
}

export async function buildRegisterTx(ctx: TxCtx, owner: PublicKey) {
  const { payment } = ctx.programs;
  const merchant = merchantPda(payment.programId, owner);
  const ix = await payment.methods
    .registerMerchant(DEFAULT_MERCHANT_BPS)
    .accountsStrict({
      owner,
      merchant,
      payoutMint: ctx.deployments.btcMint,
      systemProgram: SystemProgram.programId,
    })
    .instruction();
  return { transaction: await toBase64Tx(ctx.chain, owner, [ix]), merchantPda: merchant };
}

export async function buildCreateInvoiceTx(
  ctx: TxCtx,
  owner: PublicKey,
  merchant: PublicKey,
  reference: PublicKey,
  amounts: { myrSen: bigint; usdCents: bigint; btcBase: bigint },
) {
  const { payment } = ctx.programs;
  const invoice = invoicePda(payment.programId, merchant, reference);
  const ix = await payment.methods
    .createInvoice(bn(amounts.myrSen), bn(amounts.usdCents), bn(amounts.btcBase))
    .accountsStrict({ owner, merchant, reference, invoice, systemProgram: SystemProgram.programId })
    .instruction();
  return { transaction: await toBase64Tx(ctx.chain, owner, [ix]), invoicePda: invoice };
}

/** FR-23: [create merchant ATA (idempotent), pay_invoice]. Fee payer = buyer. */
export async function buildPayTx(
  ctx: TxCtx,
  a: {
    buyer: PublicKey;
    invoice: PublicKey;
    merchant: PublicKey;
    merchantOwner: PublicKey;
    merchantAta: PublicKey;
    reference: PublicKey;
    maxLamports: bigint;
  },
) {
  const { payment, mockSwap } = ctx.programs;
  const d = ctx.deployments;
  const ataIx = createAssociatedTokenAccountIdempotentInstruction(
    a.buyer,
    a.merchantAta,
    a.merchantOwner,
    d.btcMint,
    TOKEN_PROGRAM_ID,
    ASSOCIATED_TOKEN_PROGRAM_ID,
  );
  const payIx = await payment.methods
    .payInvoice(bn(a.maxLamports))
    .accountsStrict({
      buyer: a.buyer,
      invoice: a.invoice,
      merchant: a.merchant,
      merchantBtcAta: a.merchantAta,
      btcMint: d.btcMint,
      reference: a.reference,
      oracle: d.oracle,
      pool: d.pool,
      btcVault: d.btcVault,
      mockSwapProgram: mockSwap.programId,
      tokenProgram: TOKEN_PROGRAM_ID,
      systemProgram: SystemProgram.programId,
    })
    .instruction();
  return toBase64Tx(ctx.chain, a.buyer, [ataIx, payIx]);
}

/** merchant = invoice.merchant (from chain), owner + fee payer = the requesting wallet. */
export async function buildCancelTx(ctx: TxCtx, owner: PublicKey, merchant: PublicKey, invoice: PublicKey) {
  const ix = await ctx.programs.payment.methods
    .cancelInvoice()
    .accountsStrict({ owner, merchant, invoice })
    .instruction();
  return toBase64Tx(ctx.chain, owner, [ix]);
}
