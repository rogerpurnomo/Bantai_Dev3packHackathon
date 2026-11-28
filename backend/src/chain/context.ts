// Chain access. `Chain` is the only thing that does network I/O; HTTP tests
// replace it with a fake. Programs are used only as coders and instruction
// builders: their provider wallet refuses to sign, and the backend holds no
// key for the payment program at all.
import { AnchorProvider, Program } from "@anchor-lang/core";
import {
  AccountInfo,
  Connection,
  GetProgramAccountsFilter,
  PublicKey,
  SendTransactionError,
  SignatureStatus,
  Transaction,
  VersionedTransaction,
} from "@solana/web3.js";
import paymentIdl from "../generated/idl/payment_program.json";
import mockSwapIdl from "../generated/idl/mock_swap.json";
import type { PaymentProgram } from "../generated/types/payment_program";
import type { MockSwap } from "../generated/types/mock_swap";
import { withRpc } from "./rpc";
import { buildErrorTables, type ErrorTables } from "./anchorErrors";

export const PAYMENT_IDL_ADDRESS: string = paymentIdl.address;
export const MOCK_SWAP_IDL_ADDRESS: string = mockSwapIdl.address;

/** Simulation / preflight rejected the transaction (as opposed to a network failure). */
export class SendFailure extends Error {
  constructor(
    message: string,
    public readonly logs: string[],
  ) {
    super(message);
    this.name = "SendFailure";
  }
}

export interface Chain {
  getAccountInfo(pk: PublicKey): Promise<AccountInfo<Buffer> | null>;
  getProgramAccounts(
    programId: PublicKey,
    filters: GetProgramAccountsFilter[],
  ): Promise<{ pubkey: PublicKey; account: AccountInfo<Buffer> }[]>;
  getSlot(timeoutMs?: number): Promise<number>;
  getVersion(timeoutMs?: number): Promise<unknown>;
  getBalance(pk: PublicKey): Promise<number>;
  getLatestBlockhash(): Promise<{ blockhash: string; lastValidBlockHeight: number }>;
  /** Throws SendFailure (with logs) when preflight rejects, HttpError 502 on network failure. */
  sendRawTransaction(bytes: Buffer): Promise<string>;
  getSignatureStatus(signature: string): Promise<SignatureStatus | null>;
  getTransactionLogs(signature: string): Promise<string[] | null>;
}

export type Programs = {
  payment: Program<PaymentProgram>;
  mockSwap: Program<MockSwap>;
  errorTables: ErrorTables;
};

const neverSigns = {
  publicKey: PublicKey.default,
  signTransaction: async <T extends Transaction | VersionedTransaction>(_tx: T): Promise<T> => {
    throw new Error("backend provider never signs");
  },
  signAllTransactions: async <T extends Transaction | VersionedTransaction>(_txs: T[]): Promise<T[]> => {
    throw new Error("backend provider never signs");
  },
};

export function createPrograms(connection: Connection): Programs {
  const provider = new AnchorProvider(connection, neverSigns, { commitment: "confirmed" });
  return {
    payment: new Program<PaymentProgram>(paymentIdl as PaymentProgram, provider),
    mockSwap: new Program<MockSwap>(mockSwapIdl as MockSwap, provider),
    errorTables: buildErrorTables(paymentIdl, mockSwapIdl),
  };
}

export class RpcChain implements Chain {
  constructor(public readonly connection: Connection) {}

  getAccountInfo(pk: PublicKey) {
    return withRpc(() => this.connection.getAccountInfo(pk, "confirmed"));
  }

  async getProgramAccounts(programId: PublicKey, filters: GetProgramAccountsFilter[]) {
    const res = await withRpc(() => this.connection.getProgramAccounts(programId, { commitment: "confirmed", filters }), 15_000);
    return res.map((r) => ({ pubkey: r.pubkey, account: r.account }));
  }

  getSlot(timeoutMs = 8000) {
    return withRpc(() => this.connection.getSlot("confirmed"), timeoutMs);
  }

  getVersion(timeoutMs = 8000) {
    return withRpc(() => this.connection.getVersion(), timeoutMs);
  }

  getBalance(pk: PublicKey) {
    return withRpc(() => this.connection.getBalance(pk, "confirmed"));
  }

  getLatestBlockhash() {
    return withRpc(() => this.connection.getLatestBlockhash("confirmed"));
  }

  async sendRawTransaction(bytes: Buffer): Promise<string> {
    let failure: SendFailure | null = null;
    const sig = await withRpc(async () => {
      try {
        return await this.connection.sendRawTransaction(bytes, {
          skipPreflight: false,
          preflightCommitment: "confirmed",
          maxRetries: 3,
        });
      } catch (e) {
        if (!(e instanceof SendTransactionError)) throw e;
        let logs: string[] = e.logs ?? [];
        if (logs.length === 0) logs = (await e.getLogs(this.connection).catch(() => [])) ?? [];
        failure = new SendFailure(e.transactionError?.message ?? e.message, logs);
        return null;
      }
    }, 15_000);
    if (failure) throw failure;
    return sig as string;
  }

  async getSignatureStatus(signature: string) {
    const res = await withRpc(() => this.connection.getSignatureStatuses([signature]));
    return res.value[0] ?? null;
  }

  async getTransactionLogs(signature: string) {
    const tx = await withRpc(() =>
      this.connection.getTransaction(signature, { commitment: "confirmed", maxSupportedTransactionVersion: 0 }),
    );
    return tx?.meta?.logMessages ?? null;
  }
}
