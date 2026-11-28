// Account reads with owner + discriminator checks (DR-1): an account that is
// missing, owned by another program, or of another account type is "not found".
import bs58 from "bs58";
import { AccountInfo, PublicKey } from "@solana/web3.js";
import type { Program } from "@anchor-lang/core";
import type { PaymentProgram } from "../generated/types/payment_program";
import { notFound } from "../errors";
import type { Chain } from "./context";
import { merchantPda } from "./pdas";

export type InvoiceStatus = "Pending" | "Paid" | "Cancelled";

export type InvoiceRecord = {
  merchant: PublicKey;
  reference: PublicKey;
  myrSen: bigint;
  usdCents: bigint;
  btcAmount: bigint;
  slippageBps: number;
  createdAt: number;
  expiresAt: number;
  status: InvoiceStatus;
};

export type MerchantRecord = {
  pda: PublicKey;
  owner: PublicKey;
  payoutMint: PublicKey;
  defaultSlippageBps: number;
};

type AccountName = "invoice" | "merchant";

/** The 8-byte account discriminator from the IDL (same bytes the coder checks). */
export function discriminatorOf(program: Program<PaymentProgram>, name: AccountName): Buffer {
  const acc = program.idl.accounts?.find((a) => a.name === name);
  if (!acc) throw new Error(`IDL has no ${name} account`);
  return Buffer.from(acc.discriminator);
}

function isAccountOf(program: Program<PaymentProgram>, info: AccountInfo<Buffer> | null, name: AccountName): info is AccountInfo<Buffer> {
  if (!info || !info.owner.equals(program.programId)) return false;
  const disc = discriminatorOf(program, name);
  return info.data.length >= 8 && info.data.subarray(0, 8).equals(disc);
}

const statusName = (s: Record<string, unknown>): InvoiceStatus => {
  const k = Object.keys(s)[0];
  return k === "paid" ? "Paid" : k === "cancelled" ? "Cancelled" : "Pending";
};

function toInvoice(program: Program<PaymentProgram>, data: Buffer): InvoiceRecord {
  const r = program.coder.accounts.decode("invoice", data);
  return {
    merchant: r.merchant,
    reference: r.reference,
    myrSen: BigInt(r.myrSen.toString()),
    usdCents: BigInt(r.usdCents.toString()),
    btcAmount: BigInt(r.btcAmount.toString()),
    slippageBps: r.slippageBps,
    createdAt: Number(r.createdAt.toString()),
    expiresAt: Number(r.expiresAt.toString()),
    status: statusName(r.status as Record<string, unknown>),
  };
}

/** DR-1: only the RPC call runs inside withRpc (in Chain); every non-invoice account is a 404. */
export async function fetchInvoiceRaw(chain: Chain, program: Program<PaymentProgram>, pda: PublicKey): Promise<InvoiceRecord> {
  const info = await chain.getAccountInfo(pda);
  if (!isAccountOf(program, info, "invoice")) throw notFound("InvoiceNotFound", "invoice not found");
  return toInvoice(program, info.data);
}

export async function fetchMerchant(chain: Chain, program: Program<PaymentProgram>, owner: PublicKey): Promise<MerchantRecord | null> {
  const pda = merchantPda(program.programId, owner);
  return fetchMerchantByPda(chain, program, pda);
}

export async function fetchMerchantByPda(
  chain: Chain,
  program: Program<PaymentProgram>,
  pda: PublicKey,
): Promise<MerchantRecord | null> {
  const info = await chain.getAccountInfo(pda);
  if (!isAccountOf(program, info, "merchant")) return null;
  const r = program.coder.accounts.decode("merchant", info.data);
  return { pda, owner: r.owner, payoutMint: r.payoutMint, defaultSlippageBps: r.defaultSlippageBps };
}

/** Merchant PDA -> owner. The owner of a Merchant account never changes, so the memo never goes stale. */
export class MerchantOwnerMemo {
  private readonly owners = new Map<string, PublicKey>();

  remember(m: MerchantRecord): void {
    this.owners.set(m.pda.toBase58(), m.owner);
  }

  async resolve(chain: Chain, program: Program<PaymentProgram>, pda: PublicKey): Promise<PublicKey> {
    const hit = this.owners.get(pda.toBase58());
    if (hit) return hit;
    const m = await fetchMerchantByPda(chain, program, pda);
    if (!m) throw notFound("MerchantNotFound", "merchant not found");
    this.remember(m);
    return m.owner;
  }
}

/** Same filters program.account.invoice.all() would send: discriminator + merchant at offset 8. Newest first, max 100. */
export async function listInvoices(
  chain: Chain,
  program: Program<PaymentProgram>,
  merchant: PublicKey,
): Promise<{ pda: PublicKey; invoice: InvoiceRecord }[]> {
  const disc = discriminatorOf(program, "invoice");
  const rows = await chain.getProgramAccounts(program.programId, [
    { memcmp: { offset: 0, bytes: bs58.encode(disc) } },
    { memcmp: { offset: 8, bytes: merchant.toBase58() } },
  ]);
  return rows
    .filter((r) => isAccountOf(program, r.account, "invoice"))
    .map((r) => ({ pda: r.pubkey, invoice: toInvoice(program, r.account.data) }))
    .sort((a, b) => b.invoice.createdAt - a.invoice.createdAt)
    .slice(0, 100);
}
