// POST /tx/submit relay (design §7.5). Transaction bytes are never logged.
import { HttpError, badGateway, badRequest } from "../errors";
import { log } from "../log";
import { parseSignedTx } from "../validate";
import { mapProgramError, type ErrorTables } from "./anchorErrors";
import { SendFailure, type Chain } from "./context";
import { PublicKey } from "@solana/web3.js";

export type SubmitDeps = {
  chain: Chain;
  paymentProgramId: PublicKey;
  errorTables: ErrorTables;
  sleep?: (ms: number) => Promise<void>;
  confirmTimeoutMs?: number;
};

const defaultSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Turns failure logs / an RPC error message into a 400 (FR-29). */
export function failureToHttp(logs: string[], message: string, tables: ErrorTables): HttpError {
  const mapped = mapProgramError(logs, tables);
  if (mapped) return badRequest(mapped.code, mapped.message);
  const text = `${message}\n${logs.join("\n")}`;
  if (/blockhash not found|block height exceeded|BlockhashNotFound/i.test(text)) {
    return badRequest("BlockhashExpired", "Transaction blockhash expired; request a new transaction and sign again");
  }
  if (/already been processed|AlreadyProcessed/i.test(text)) {
    return badRequest("AlreadyProcessed", "This transaction was already submitted");
  }
  if (/insufficient (funds|lamports)|no record of a prior credit|InsufficientFundsForFee/i.test(text)) {
    return badRequest("InsufficientFunds", "The fee payer does not have enough SOL");
  }
  const line = logs.find((l) => /failed|error/i.test(l)) ?? message;
  return badRequest("SimulationFailed", line.slice(0, 300));
}

/** Polls every 1 s until confirmed/finalized; maps an on-chain error to 400; timeout -> 502 ConfirmTimeout. */
export async function confirmSignature(deps: SubmitDeps, signature: string, timeoutMs: number): Promise<void> {
  const sleep = deps.sleep ?? defaultSleep;
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const status = await deps.chain.getSignatureStatus(signature).catch(() => null);
    if (status?.err) {
      const logs = (await deps.chain.getTransactionLogs(signature).catch(() => null)) ?? [];
      throw failureToHttp(logs, JSON.stringify(status.err), deps.errorTables);
    }
    if (status?.confirmationStatus === "confirmed" || status?.confirmationStatus === "finalized") return;
    await sleep(1000);
  }
  throw badGateway("ConfirmTimeout", `Transaction ${signature} was not confirmed in time; check it on Explorer`);
}

export async function submitSignedTx(deps: SubmitDeps, transaction: unknown): Promise<{ signature: string }> {
  const started = Date.now();
  const { tx, bytes } = parseSignedTx(transaction);
  if (!tx.verifySignatures()) {
    throw badRequest("MissingSignature", "Transaction is missing a required signature");
  }
  if (!tx.instructions.some((ix) => ix.programId.equals(deps.paymentProgramId))) {
    throw badRequest("UnsupportedTransaction", "Only Bantai payment-program transactions are relayed");
  }
  let signature: string;
  try {
    signature = await deps.chain.sendRawTransaction(bytes);
  } catch (e) {
    if (e instanceof SendFailure) throw failureToHttp(e.logs, e.message, deps.errorTables);
    throw e;
  }
  await confirmSignature(deps, signature, deps.confirmTimeoutMs ?? 40_000);
  log.info("tx submitted", { sig: signature, durationMs: Date.now() - started });
  return { signature };
}
