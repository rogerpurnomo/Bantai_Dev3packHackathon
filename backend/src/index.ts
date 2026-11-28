// Startup (design §7.2): config -> deployments + IDL check -> deps -> listen -> price sync.
import { Connection } from "@solana/web3.js";
import { ConfigError, loadConfig, type Config } from "./config";
import { loadDeployments } from "./deployments";
import { createApp } from "./app";
import { MOCK_SWAP_IDL_ADDRESS, PAYMENT_IDL_ADDRESS, RpcChain, createPrograms } from "./chain/context";
import { OracleReader } from "./chain/oracle";
import { MerchantOwnerMemo } from "./chain/reads";
import { log } from "./log";
import { fetchCoinGeckoPrices } from "./prices/coingecko";
import { fetchHermesPrices } from "./prices/hermes";
import { PriceSync, type PriceFeed } from "./prices/sync";

function priceFeed(c: Config): PriceFeed {
  if (c.priceSource === "pyth") {
    return { name: "pyth-hermes", fetch: () => fetchHermesPrices(c.hermesUrl, { apiKey: c.pythApiKey ?? undefined }) };
  }
  return { name: "coingecko", fetch: () => fetchCoinGeckoPrices(c.coingeckoUrl) };
}

async function main() {
  let config: Config;
  let deployments;
  try {
    config = loadConfig();
    deployments = loadDeployments(config.deploymentsFile, {
      cluster: config.cluster,
      paymentProgramId: PAYMENT_IDL_ADDRESS,
      mockSwapProgramId: MOCK_SWAP_IDL_ADDRESS,
    });
  } catch (e) {
    if (e instanceof ConfigError) {
      console.error(e.message);
      process.exit(1);
    }
    throw e;
  }

  const connection = new Connection(config.rpcUrl, "confirmed");
  const chain = new RpcChain(connection);
  const programs = createPrograms(connection);
  const oracle = new OracleReader(chain, programs.mockSwap, deployments.oracle);
  const priceSync = new PriceSync({
    chain,
    oracle,
    mockSwap: programs.mockSwap,
    oraclePda: deployments.oracle,
    errorTables: programs.errorTables,
    authority: config.oracleAuthority,
    feed: priceFeed(config),
    intervalSecs: config.priceSyncIntervalSecs,
    onDemandRefreshSecs: config.onDemandRefreshSecs,
  });
  if (!config.oracleAuthority) log.warn("ORACLE_AUTHORITY_SECRET not set; price sync disabled");
  if (!config.adminToken) log.warn("ADMIN_TOKEN not set; /admin/sync-prices disabled");

  const app = createApp({
    config,
    deployments,
    chain,
    programs,
    oracle,
    priceSync,
    memo: new MerchantOwnerMemo(),
    clock: { nowSecs: () => Math.floor(Date.now() / 1000) },
  });

  const server = app.listen(config.port, () => {
    log.info("listening", {
      port: config.port,
      cluster: deployments.cluster,
      publicBaseUrl: config.publicBaseUrl,
      priceSource: priceFeed(config).name,
    });
  });

  // Reachability only: a flaky RPC at boot must not stop the server.
  chain.getVersion(5000).then(
    // RPC_URL is not logged: hosted RPC URLs often embed an API key.
    (v) => log.info("rpc reachable", { version: (v as { "solana-core"?: string })["solana-core"] }),
    () => log.warn("rpc unreachable at startup"),
  );
  priceSync.start();

  const shutdown = () => {
    priceSync.stop();
    server.close(() => process.exit(0));
  };
  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
}

main().catch((e) => {
  console.error(`fatal: ${(e as Error).message}`);
  process.exit(1);
});
