// Test doubles: an in-memory Chain, a fixed oracle and a scriptable PriceSync.
import { BN } from "@anchor-lang/core";
import { AccountInfo, Connection, Keypair, PublicKey, SignatureStatus } from "@solana/web3.js";
import type { Config } from "../src/config";
import type { Deployments } from "../src/deployments";
import type { AppDeps } from "../src/deps";
import { type Chain, MOCK_SWAP_IDL_ADDRESS, PAYMENT_IDL_ADDRESS, createPrograms } from "../src/chain/context";
import type { OracleSnapshot, OracleSource } from "../src/chain/oracle";
import { invoicePda, merchantPda, oraclePda, poolPda, vaultPda } from "../src/chain/pdas";
import { MerchantOwnerMemo } from "../src/chain/reads";
import type { PriceSyncLike, SyncResult, SyncStatus } from "../src/prices/sync";

export const programs = createPrograms(new Connection("http://127.0.0.1:1"));
export const PAYMENT_ID = new PublicKey(PAYMENT_IDL_ADDRESS);
export const MOCK_SWAP_ID = new PublicKey(MOCK_SWAP_IDL_ADDRESS);
export const NOW = 1_800_000_000;

export function makeDeployments(): Deployments {
  const btcMint = Keypair.generate().publicKey;
  const pool = poolPda(MOCK_SWAP_ID, btcMint);
  return {
    cluster: "localnet",
    paymentProgramId: PAYMENT_ID,
    mockSwapProgramId: MOCK_SWAP_ID,
    btcMint,
    btcDecimals: 8,
    oracle: oraclePda(MOCK_SWAP_ID),
    oracleAuthority: Keypair.generate().publicKey,
    pool,
    btcVault: vaultPda(MOCK_SWAP_ID, pool),
  };
}

export class FakeChain implements Chain {
  accounts = new Map<string, AccountInfo<Buffer>>();
  sent: Buffer[] = [];
  calls: string[] = [];
  balance = 1_000_000_000;
  balanceFails = false;
  slotFails = false;
  sendImpl: ((bytes: Buffer) => Promise<string>) | null = null;
  status: SignatureStatus | null = { slot: 1, confirmations: 1, err: null, confirmationStatus: "confirmed" };

  set(pk: PublicKey, owner: PublicKey, data: Buffer): void {
    this.accounts.set(pk.toBase58(), { data, owner, lamports: 1_000_000, executable: false, rentEpoch: 0 });
  }
  async getAccountInfo(pk: PublicKey) {
    this.calls.push(`getAccountInfo:${pk.toBase58()}`);
    return this.accounts.get(pk.toBase58()) ?? null;
  }
  async getProgramAccounts(programId: PublicKey) {
    this.calls.push("getProgramAccounts");
    return [...this.accounts.entries()]
      .filter(([, a]) => a.owner.equals(programId))
      .map(([k, account]) => ({ pubkey: new PublicKey(k), account }));
  }
  async getSlot() {
    this.calls.push("getSlot");
    if (this.slotFails) throw new Error("down");
    return 1;
  }
  async getVersion() {
    return { "solana-core": "test" };
  }
  async getBalance() {
    this.calls.push("getBalance");
    if (this.balanceFails) throw new Error("balance rpc down");
    return this.balance;
  }
  async getLatestBlockhash() {
    return { blockhash: "11111111111111111111111111111111", lastValidBlockHeight: 100 };
  }
  async sendRawTransaction(bytes: Buffer) {
    this.sent.push(bytes);
    if (this.sendImpl) return this.sendImpl(bytes);
    return "5".repeat(64);
  }
  async getSignatureStatus() {
    return this.status;
  }
  async getTransactionLogs() {
    return [];
  }
}

export const snapshot = (over: Partial<OracleSnapshot> = {}): OracleSnapshot => ({
  authority: Keypair.generate().publicKey,
  solUsd: 150n * 10n ** 8n,
  btcUsd: 90_000n * 10n ** 8n,
  expo: -8,
  updatedAt: NOW - 10,
  maxAgeSecs: 3600,
  ...over,
});

export class FakeOracle implements OracleSource {
  constructor(public snap: OracleSnapshot = snapshot()) {}
  fail = false;
  async get() {
    if (this.fail) throw new Error("rpc down");
    return this.snap;
  }
  peek(): OracleSnapshot | null {
    return this.snap;
  }
  invalidate() {}
}

export class FakePriceSync implements PriceSyncLike {
  syncCalls = 0;
  constructor(
    public oracle: FakeOracle,
    public st: SyncStatus = "disabled",
  ) {}
  status() {
    return this.st;
  }
  isEnabled() {
    return this.st !== "disabled";
  }
  lastSource() {
    return null;
  }
  feedName() {
    return "coingecko" as const;
  }
  authorityLamports() {
    return null;
  }
  async syncOnce(): Promise<SyncResult> {
    this.syncCalls++;
    return { source: "coingecko", solUsd: "150.00", btcUsd: "90000.00", signature: "sig" };
  }
  async ensureFresh() {
    return this.oracle.get();
  }
}

export function makeConfig(over: Partial<Config> = {}): Config {
  return {
    port: 4000,
    cluster: "localnet",
    deploymentsFile: "/dev/null",
    rpcUrl: "http://127.0.0.1:8899",
    publicBaseUrl: "http://localhost:4000",
    corsOrigins: ["http://localhost:3000"],
    usdMyrRate: "4.4",
    rateMicro: 4_400_000n,
    oracleAuthority: null,
    adminToken: null,
    priceSyncIntervalSecs: 45,
    payIconUrl: "http://localhost:4000/static/icon.svg",
    priceSource: "coingecko",
    coingeckoUrl: "https://api.coingecko.com/api/v3",
    hermesUrl: "https://hermes.pyth.network",
    pythApiKey: null,
    onDemandRefreshSecs: 60,
    ...over,
  };
}

export type TestDeps = AppDeps & { chain: FakeChain; oracle: FakeOracle; priceSync: FakePriceSync };

export function makeDeps(over: { config?: Partial<Config>; syncStatus?: SyncStatus } = {}): TestDeps {
  const oracle = new FakeOracle();
  return {
    config: makeConfig(over.config),
    deployments: makeDeployments(),
    chain: new FakeChain(),
    programs,
    oracle,
    priceSync: new FakePriceSync(oracle, over.syncStatus ?? "disabled"),
    memo: new MerchantOwnerMemo(),
    clock: { nowSecs: () => NOW },
  };
}

const bn = (v: bigint | number) => new BN(v.toString());

/** Writes a Merchant account for `owner` into the fake chain and returns its PDA. */
export async function putMerchant(d: TestDeps, owner: PublicKey, bps = 200): Promise<PublicKey> {
  const pda = merchantPda(PAYMENT_ID, owner);
  const data = await programs.payment.coder.accounts.encode("merchant", {
    owner,
    payoutMint: d.deployments.btcMint,
    defaultSlippageBps: bps,
    bump: 255,
  });
  d.chain.set(pda, PAYMENT_ID, data);
  return pda;
}

export async function invoiceBytes(merchant: PublicKey, over: Record<string, unknown> = {}): Promise<Buffer> {
  return programs.payment.coder.accounts.encode("invoice", {
    merchant,
    reference: Keypair.generate().publicKey,
    myrSen: bn(2000),
    usdCents: bn(455),
    btcAmount: bn(5056),
    slippageBps: 200,
    createdAt: bn(NOW - 60),
    expiresAt: bn(NOW + 840),
    status: { pending: {} },
    bump: 254,
    ...over,
  });
}

/** Writes a Pending invoice for `merchant` (a Merchant PDA) and returns its PDA. */
export async function putInvoice(d: TestDeps, merchant: PublicKey, over: Record<string, unknown> = {}) {
  const reference = Keypair.generate().publicKey;
  const pda = invoicePda(PAYMENT_ID, merchant, reference);
  d.chain.set(pda, PAYMENT_ID, await invoiceBytes(merchant, { reference, ...over }));
  return { pda, reference };
}
