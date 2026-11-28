// The one definition of the Solana Pay transaction-request URL (FR-22).
export function solanaPayUrl(baseUrl: string, pda: string): string {
  const base = baseUrl.replace(/\/+$/, "");
  return "solana:" + encodeURIComponent(`${base}/pay/${pda}`);
}
