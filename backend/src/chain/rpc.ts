import { HttpError, badGateway } from "../errors";

/** Runs one RPC call; any failure or a timeout becomes 502 RpcError (design §7.1). */
export async function withRpc<T>(fn: () => Promise<T>, timeoutMs = 8000): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(badGateway("RpcError", "Solana RPC timed out")), timeoutMs);
  });
  try {
    return await Promise.race([fn(), timeout]);
  } catch (e) {
    if (e instanceof HttpError) throw e;
    throw badGateway("RpcError", "Solana RPC request failed");
  } finally {
    clearTimeout(timer);
  }
}
