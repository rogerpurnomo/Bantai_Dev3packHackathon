// Idempotent cluster bootstrap (design §6.1): oracle authority key, test-BTC
// mint, oracle PDA, pool + vault, liquidity, deployments/<cluster>.json.
// Every step checks before it acts, so a re-run resumes and creates nothing new.
// CLUSTER=devnet (default): run after `anchor deploy --provider.cluster devnet`.
// CLUSTER=localnet: run against a solana-test-validator started with both programs
// loaded via --bpf-program (RPC_URL defaults to http://127.0.0.1:8899).
import * as path from "path";
import { AnchorProvider, BN, Program, Wallet } from "@anchor-lang/core";
import {
  Connection,
  Keypair,
  LAMPORTS_PER_SOL,
  PublicKey,
  SystemProgram,
  Transaction,
  TransactionInstruction,
  sendAndConfirmTransaction,
} from "@solana/web3.js";
import { TOKEN_PROGRAM_ID, createMint, getAccount, getMint, mintTo } from "@solana/spl-token";
import paymentIdl from "../target/idl/payment_program.json";
import mockSwapIdl from "../target/idl/mock_swap.json";
import type { PaymentProgram } from "../target/types/payment_program";
import type { MockSwap } from "../target/types/mock_swap";
import { loadScriptEnv, parseRateMicro } from "./lib/env";
import { loadKeypair, loadOrCreateKeypair } from "./lib/keypair";
import { HermesError, fetchHermesPrices } from "./lib/hermes";
import { PriceApiError, fetchCoinGeckoPrices } from "./lib/coingecko";
import { Deployments, deploymentsFile, readDeployments, writeDeployments } from "./lib/deployments";

const EXPO = -8;
const MAX_AGE_SECS = 3600;
const FALLBACK_SOL_USD = 150n * 10n ** 8n;
const FALLBACK_BTC_USD = 90_000n * 10n ** 8n;
const AUTHORITY_MIN_LAMPORTS = 0.2 * LAMPORTS_PER_SOL;
const AUTHORITY_TOPUP_LAMPORTS = 0.5 * LAMPORTS_PER_SOL;
const LIQUIDITY_TARGET = 1_000_000_000n; // 10 test BTC
const BTC_DECIMALS = 8;

class StepError extends Error {}

async function step<T>(name: string, fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof StepError) throw e;
    throw new StepError(`step "${name}" failed: ${(e as Error).message}`);
  }
}

function fail(msg: string): never {
  throw new StepError(msg);
}

/** Same formula as the backend quote: MYR sen -> USD cents (half-up) -> BTC base units (ceil). */
function btcForMyrSen(myrSen: bigint, rateMicro: bigint, btcUsdRaw: bigint): bigint {
  const usdCents = (2n * myrSen * 1_000_000n + rateMicro) / (2n * rateMicro);
  const num = usdCents * 10n ** 14n;
  return (num + btcUsdRaw - 1n) / btcUsdRaw;
}

async function main() {
  const env = loadScriptEnv();
  const rateMicro = parseRateMicro(env.usdMyrRate);
  const connection = new Connection(env.rpcUrl, "confirmed");
  const deployer = loadKeypair(env.deployerKeypair);
  const provider = new AnchorProvider(connection, new Wallet(deployer), { commitment: "confirmed" });
  const payment = new Program<PaymentProgram>(paymentIdl as PaymentProgram, provider);
  const mockSwap = new Program<MockSwap>(mockSwapIdl as MockSwap, provider);

  const send = (ixs: TransactionInstruction[], signers: Keypair[]) => {
    const tx = new Transaction().add(...ixs);
    tx.feePayer = signers[0].publicKey;
    return sendAndConfirmTransaction(connection, tx, signers, { commitment: "confirmed" });
  };

  const file = deploymentsFile(env.cluster);
  const fileRel = path.relative(process.cwd(), file);
  console.log(`cluster ${env.cluster}, RPC ${env.rpcUrl}`);
  console.log(`deployer ${deployer.publicKey.toBase58()}`);

  // 0. Recorded deployment must belong to these program IDs.
  const recorded = readDeployments(file);
  if (recorded) {
    if (
      recorded.paymentProgramId !== payment.programId.toBase58() ||
      recorded.mockSwapProgramId !== mockSwap.programId.toBase58()
    ) {
      fail(`programs were redeployed with new IDs; delete ${fileRel} to re-bootstrap`);
    }
  }
  await step("programs deployed", async () => {
    for (const [name, id] of [
      ["payment_program", payment.programId],
      ["mock_swap", mockSwap.programId],
    ] as const) {
      const info = await connection.getAccountInfo(id);
      if (!info?.executable) {
        fail(
          `${name} ${id.toBase58()} is not deployed; ` +
            (env.cluster === "localnet"
              ? "start solana-test-validator with --bpf-program <id> target/deploy/<name>.so for both programs"
              : "run anchor deploy --provider.cluster devnet"),
        );
      }
    }
  });

  // 1. Oracle authority key (separate from the deployer / upgrade authority).
  const oracleAuthority = await step("oracle authority key", async () => {
    const { keypair, created } = loadOrCreateKeypair(env.oracleAuthorityKeypair);
    console.log(
      `${created ? "created" : "found"} oracle authority ${keypair.publicKey.toBase58()} at ${env.oracleAuthorityKeypair}`,
    );
    const balance = await connection.getBalance(keypair.publicKey);
    if (balance < AUTHORITY_MIN_LAMPORTS) {
      await send(
        [
          SystemProgram.transfer({
            fromPubkey: deployer.publicKey,
            toPubkey: keypair.publicKey,
            lamports: AUTHORITY_TOPUP_LAMPORTS,
          }),
        ],
        [deployer],
      );
      console.log(`funded oracle authority with ${AUTHORITY_TOPUP_LAMPORTS / LAMPORTS_PER_SOL} SOL`);
    } else {
      console.log(`oracle authority balance ${balance / LAMPORTS_PER_SOL} SOL, no top-up needed`);
    }
    return keypair;
  });

  // 2. Test BTC mint (8 decimals, deployer is mint authority, no freeze authority).
  const btcMint = await step("mint", async () => {
    if (recorded?.btcMint) {
      const mintPk = new PublicKey(recorded.btcMint);
      const existing = await getMint(connection, mintPk).catch(() => null);
      if (existing) {
        console.log(`mint ${mintPk.toBase58()} exists, skipping`);
        return mintPk;
      }
    }
    const mintPk = await createMint(connection, deployer, deployer.publicKey, null, BTC_DECIMALS);
    console.log(`created test BTC mint ${mintPk.toBase58()}`);
    return mintPk;
  });

  const oraclePda = PublicKey.findProgramAddressSync([Buffer.from("oracle")], mockSwap.programId)[0];
  const poolPda = PublicKey.findProgramAddressSync([Buffer.from("pool"), btcMint.toBuffer()], mockSwap.programId)[0];
  const vaultPda = PublicKey.findProgramAddressSync([Buffer.from("vault"), poolPda.toBuffer()], mockSwap.programId)[0];

  // 3. Oracle PDA, controlled by the oracle authority with expo -8.
  await step("oracle", async () => {
    const info = await connection.getAccountInfo(oraclePda);
    if (info) {
      const oracle = mockSwap.coder.accounts.decode("oracle", info.data);
      if (!oracle.authority.equals(oracleAuthority.publicKey) || oracle.expo !== EXPO) {
        fail(
          `Oracle PDA is controlled by ${oracle.authority.toBase58()} (expo ${oracle.expo}), ` +
            `expected ${oracleAuthority.publicKey.toBase58()} (expo ${EXPO}). ` +
            `Redeploy with new program IDs (anchor keys sync) and delete ${fileRel}.`,
        );
      }
      console.log(`oracle ${oraclePda.toBase58()} exists with the expected authority, skipping`);
      return;
    }
    let sol = FALLBACK_SOL_USD;
    let btc = FALLBACK_BTC_USD;
    // Price source: CoinGecko (keyless, default) or Pyth Hermes (PRICE_SOURCE=pyth, optional PYTH_API_KEY).
    // On failure fall back to fixed demo prices, with a warning.
    const sourceName = env.priceSource === "pyth" ? "Pyth Hermes" : "CoinGecko";
    try {
      const p =
        env.priceSource === "pyth"
          ? await fetchHermesPrices(env.hermesUrl, { apiKey: env.pythApiKey })
          : await fetchCoinGeckoPrices(env.coingeckoUrl);
      sol = p.solUsd;
      btc = p.btcUsd;
      console.log(`${sourceName} prices: SOL/USD ${sol} BTC/USD ${btc} (expo -8)`);
    } catch (e) {
      if (!(e instanceof HermesError) && !(e instanceof PriceApiError)) throw e;
      console.warn(`WARNING: ${sourceName} unavailable (${e.message}); using fixed demo prices SOL_USD=150 BTC_USD=90000`);
    }
    const ix = await mockSwap.methods
      .initializeOracle(new BN(sol.toString()), new BN(btc.toString()), EXPO, new BN(MAX_AGE_SECS))
      .accountsStrict({
        authority: oracleAuthority.publicKey,
        oracle: oraclePda,
        systemProgram: SystemProgram.programId,
      })
      .instruction();
    const sig = await send([ix], [oracleAuthority]);
    console.log(`initialized oracle ${oraclePda.toBase58()} (${sig})`);
  });

  // 4. Pool + vault for this mint and oracle.
  await step("pool", async () => {
    const info = await connection.getAccountInfo(poolPda);
    if (info) {
      const pool = mockSwap.coder.accounts.decode("pool", info.data);
      const checks: [string, PublicKey, PublicKey][] = [
        ["btc_mint", pool.btcMint, btcMint],
        ["btc_vault", pool.btcVault, vaultPda],
        ["oracle", pool.oracle, oraclePda],
      ];
      for (const [field, actual, expected] of checks) {
        if (!actual.equals(expected)) {
          fail(
            `Pool PDA ${poolPda.toBase58()} does not match this deployment ` +
              `(${field}: ${actual.toBase58()} != ${expected.toBase58()}). ` +
              `Redeploy with new program IDs and delete ${fileRel}.`,
          );
        }
      }
      console.log(`pool ${poolPda.toBase58()} exists and matches, skipping`);
      return;
    }
    const ix = await mockSwap.methods
      .initializePool()
      .accountsStrict({
        authority: deployer.publicKey,
        btcMint,
        oracle: oraclePda,
        pool: poolPda,
        btcVault: vaultPda,
        tokenProgram: TOKEN_PROGRAM_ID,
        systemProgram: SystemProgram.programId,
      })
      .instruction();
    const sig = await send([ix], [deployer]);
    console.log(`initialized pool ${poolPda.toBase58()} with vault ${vaultPda.toBase58()} (${sig})`);
  });

  // 5. Liquidity: top the vault up to 10 BTC when it falls below max(100 sales of RM 20, 5 BTC).
  await step("liquidity", async () => {
    const oracleInfo = await connection.getAccountInfo(oraclePda);
    if (!oracleInfo) fail("oracle account missing after init");
    const oracle = mockSwap.coder.accounts.decode("oracle", oracleInfo.data);
    const need100 = 100n * btcForMyrSen(2000n, rateMicro, BigInt(oracle.btcUsd.toString()));
    const threshold = need100 > LIQUIDITY_TARGET / 2n ? need100 : LIQUIDITY_TARGET / 2n;
    const vault = await getAccount(connection, vaultPda);
    if (vault.amount >= threshold) {
      console.log(`vault holds ${vault.amount} base units (>= ${threshold}), skipping`);
      return;
    }
    const topUp = LIQUIDITY_TARGET > vault.amount ? LIQUIDITY_TARGET - vault.amount : 0n;
    const sig = await mintTo(connection, deployer, btcMint, vaultPda, deployer, topUp);
    console.log(`minted ${topUp} base units into the vault (${sig})`);
  });

  // 6. Record public addresses.
  const deployments: Deployments = {
    cluster: env.cluster,
    paymentProgramId: payment.programId.toBase58(),
    mockSwapProgramId: mockSwap.programId.toBase58(),
    btcMint: btcMint.toBase58(),
    btcDecimals: 8,
    oracle: oraclePda.toBase58(),
    oracleAuthority: oracleAuthority.publicKey.toBase58(),
    pool: poolPda.toBase58(),
    btcVault: vaultPda.toBase58(),
    updatedAt: new Date().toISOString(),
  };
  writeDeployments(deployments, file);
  console.log(`wrote ${fileRel}`);

  // 7. Next steps. The secret itself is never printed.
  const keyPath = env.oracleAuthorityKeypair;
  console.log("\nNext steps:");
  console.log(`  ${env.cluster === "devnet" ? "" : `CLUSTER=${env.cluster} `}npm run sync`);
  console.log(
    `  Set ORACLE_AUTHORITY_SECRET to the JSON array in ${keyPath} ` +
      `(e.g. ORACLE_AUTHORITY_SECRET="$(cat ${keyPath})"); a base58 secret key is also accepted.`,
  );
}

main().catch((e) => {
  console.error(`setup-devnet: ${(e as Error).message}`);
  process.exit(1);
});
