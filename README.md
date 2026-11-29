<p align="center"><img src="design/logo/bantai-logo-light.png" alt="Bantai logo: Price in ringgit. Get paid in Bitcoin." width="480"></p>

# Bantai

A Malaysian merchant prices a sale in ringgit (MYR). The buyer scans a Solana Pay QR and pays in SOL. In one atomic transaction the SOL is swapped into a test BTC token and the merchant receives at least the quoted BTC amount, or the whole transaction reverts.

**Live demo:** https://bantai-dev3pack-hackathon.vercel.app (devnet; set your wallet to Devnet). Backend API: https://bantai-dev3packhackathon.onrender.com ([health](https://bantai-dev3packhackathon.onrender.com/health)). The backend runs on Render's free tier and may take about a minute to wake up after 15 idle minutes.

This is a hackathon demo (Dev3pack 2026). The swap is a mock pool, "BTC" is a test SPL token with 8 decimals, and the USD/MYR rate is fixed. See [What is mocked](#what-is-mocked-and-limitations).

## Status

| Item | Status |
|---|---|
| Programs, backend, frontend | Built and tested |
| End-to-end payment on a **local validator** | Passed (register merchant, invoice for RM 20, buyer pays, invoice Paid, merchant received 7664 base units = the quoted minimum) |
| **Devnet deployment** | Deployed. Both programs, test BTC mint, oracle and pool are live on devnet (addresses below). |
| End-to-end payment on **devnet** | Passed (RM 20 invoice, buyer paid, invoice Paid, merchant received 7656 base units = the quoted minimum; [pay tx](https://explorer.solana.com/tx/477W6e4AQWnSK4FMqCGX2jAPAveMfs2p2gLgY9TMmZHkJMuPoxwx2ctKExbZcaVjh82msQ1zVdQT2CX8jkcyUb9H?cluster=devnet)) |
| Hosted frontend (Vercel) and backend (Render) | Live: [frontend](https://bantai-dev3pack-hackathon.vercel.app), [backend](https://bantai-dev3packhackathon.onrender.com/health) on devnet, with CoinGecko price sync enabled |

The end-to-end runs signed transactions with keypair files through the same backend endpoints a wallet uses. No browser wallet was driven in those runs.

## Architecture

Three parts, talking only over HTTP and through the chain:

- **`programs/`**: two Anchor 1.2.2 programs.
  - `payment_program` owns `Merchant` and `Invoice` accounts. `pay_invoice` CPIs into mock-swap, then checks the merchant's BTC balance rose by at least the invoice's slippage floor and marks the invoice Paid. Only `pay_invoice` can mark an invoice Paid; only the merchant owner can cancel.
  - `mock_swap` owns a price `Oracle` (SOL/USD, BTC/USD, written only by the oracle authority) and a liquidity `Pool` with a test-BTC vault. `swap_sol_for_exact_btc` takes the buyer's SOL into the pool and sends the exact BTC amount to the merchant.
- **`backend/`**: Express 5 + TypeScript. The only component that reads the chain, computes quotes (MYR → USD cents → BTC base units), builds **unsigned** transactions, serves the Solana Pay transaction-request endpoint, relays signed transactions and syncs prices into the oracle.
- **`frontend/`**: Next.js 16 / React 19. No API routes, no keys, no RPC calls. It talks only to the backend (`NEXT_PUBLIC_API_URL`), renders the QR from the backend's `solanaPayUrl` (one QR per sale, never stored), and the browser wallet only signs.
- **`scripts/`**: cluster bootstrap (test BTC mint, oracle, pool, liquidity), IDL sync into the backend, and a scripted end-to-end smoke test.
- **`tests/`**: Anchor/litesvm tests for both programs.

```mermaid
flowchart LR
  W[Wallet: browser or phone] -- signs --> F[Frontend - Next.js on Vercel]
  F -- HTTPS JSON --> B[Backend - Express on Render]
  W -- Solana Pay GET/POST /pay --> B
  B -- RPC --> P[payment_program]
  P -- CPI --> S[mock_swap: oracle + pool]
  C[CoinGecko public API] -- prices --> B
  B -- update_prices as oracle authority --> S
```

```mermaid
sequenceDiagram
  participant M as Merchant wallet
  participant F as Frontend
  participant B as Backend
  participant Ch as Chain
  participant Bu as Buyer wallet
  M->>F: enter RM 20
  F->>B: POST /invoices/create-tx
  B-->>F: unsigned create_invoice tx + invoicePda
  M->>F: sign
  F->>B: POST /tx/submit
  B->>Ch: create_invoice
  F->>F: checkout page shows QR (solana:https://BACKEND/pay/PDA)
  Bu->>B: GET /pay/PDA, then POST /pay/PDA {account}
  B-->>Bu: unsigned tx: create merchant ATA (idempotent) + pay_invoice
  Bu->>Ch: sign and send
  Ch->>Ch: pay_invoice -> CPI swap_sol_for_exact_btc -> SOL to pool, BTC to merchant -> invoice Paid
  F->>B: poll GET /invoices/PDA -> Paid
```

### Prices

Prices come from the **CoinGecko public API** (keyless). The backend, acting as the oracle authority, writes them into the mock-swap oracle account on an interval and on demand. If CoinGecko fails, the oracle keeps the **last good value**. When the setup script creates the oracle it also tries CoinGecko first; if that fails it writes **fixed demo prices** (SOL $150, BTC $90,000). `GET /prices` labels which of these is in use. USD/MYR is a fixed demo rate from env (`USD_MYR_RATE`, default 4.4). Pyth Hermes is still supported (`PRICE_SOURCE=pyth`), but it now requires an API key.

## Addresses (devnet)

| Account | Address |
|---|---|
| payment_program | [EX2bc6YnPEFC17AScyxfWkZoHkNWr2rKCTiCN3o9dY3a](https://explorer.solana.com/address/EX2bc6YnPEFC17AScyxfWkZoHkNWr2rKCTiCN3o9dY3a?cluster=devnet) |
| mock_swap | [5mmeGwSoSPbFJQ4Rx97mteuMskYoEzzXN4gYj3vp7F8H](https://explorer.solana.com/address/5mmeGwSoSPbFJQ4Rx97mteuMskYoEzzXN4gYj3vp7F8H?cluster=devnet) |
| Test BTC mint (8 decimals) | [8EdCeE88s9faLgNt3kykbotwn4TdeB2VXJNdoomFmJTT](https://explorer.solana.com/address/8EdCeE88s9faLgNt3kykbotwn4TdeB2VXJNdoomFmJTT?cluster=devnet) |
| Oracle / oracle authority | [78tG88Hu7ZvL1BXMyFAp13mC4m7opBrNYWCFgd5iz8Qy](https://explorer.solana.com/address/78tG88Hu7ZvL1BXMyFAp13mC4m7opBrNYWCFgd5iz8Qy?cluster=devnet) / `ARYqfC8GrVfNCUFN8G4z7FeMwtv2CNBvBqtMVP1Ukva9` |
| Pool / BTC vault | [2p33YAQwDxUX51HtXK8idigVZuEZpPi7H6Kj2KWrYp1a](https://explorer.solana.com/address/2p33YAQwDxUX51HtXK8idigVZuEZpPi7H6Kj2KWrYp1a?cluster=devnet) / [CB1dMRYz9xVHRDETXaXBpyTYAdeJk9JEufww1UPHmzqh](https://explorer.solana.com/address/CB1dMRYz9xVHRDETXaXBpyTYAdeJk9JEufww1UPHmzqh?cluster=devnet) |

The same addresses are in `deployments/devnet.json`. The program IDs are fixed by the keypairs in `target/deploy/` (gitignored, kept by the deployer). Someone else cloning the repo who wants their own deployment runs `anchor keys sync` and gets different IDs.

## API endpoints (backend)

Errors are always `{ "error": { "code", "message" } }`.

| Method and path | Purpose | Main errors |
|---|---|---|
| `GET /health` | Cluster, program IDs, RPC reachability, oracle age, price-sync state. Render health check and pinger target. | always 200 |
| `GET /prices` | SOL/USD, BTC/USD, USD/MYR with source labels | 502 |
| `GET /quote?myr=20` | MYR → USD → BTC quote and SOL estimate | 400 InvalidAmount |
| `POST /merchants/register-tx` `{merchant}` | Unsigned `register_merchant` tx | 400, 409 MerchantAlreadyRegistered |
| `GET /merchants/:pubkey` | Merchant account | 404 MerchantNotFound |
| `POST /invoices/create-tx` `{merchant, myrAmount}` | Unsigned `create_invoice` tx, invoice PDA, quote | 400, 404, 503 OracleStale |
| `GET /invoices?merchant=` | Merchant's invoices (newest first, max 100) | 400 |
| `GET /invoices/:pda` | Invoice view with status and `solanaPayUrl` | 404 InvoiceNotFound |
| `POST /invoices/:pda/cancel-tx` `{merchant}` | Unsigned `cancel_invoice` tx (non-owners fail on-chain with Unauthorized) | 404, 409, 410 |
| `GET /pay/:pda` | Solana Pay transaction request: `{label, icon}` | 400 |
| `POST /pay/:pda` `{account}` | Solana Pay transaction request: unsigned pay tx, buyer is fee payer | 404, 409 InvoiceNotPending, 410 InvoiceExpired, 503 OracleStale |
| `POST /tx/submit` `{transaction}` | Relay a wallet-signed tx and confirm it | 400 (validation or program error), 502 |
| `POST /admin/sync-prices` | Force a price sync. Needs `Authorization: Bearer $ADMIN_TOKEN`. | 503 AdminDisabled, 401, 503 PriceSyncDisabled |

CORS applies to the browser API (`CORS_ORIGIN` allow-list). `/pay/*` is open to any origin, as Solana Pay wallets require.

## Prerequisites

- Rust (stable), solana-cli 4.4.1 (Agave), anchor-cli 1.2.2 via `avm`
- Node ≥ 20.18 (24 recommended), npm 11
- `cloudflared` (optional, to test a phone wallet against a local backend)

## Build and test

```sh
npm install                      # root: tests and scripts
anchor build
npm test                         # anchor test --validator legacy
(cd backend && npm install && npm run build && npm test)
(cd frontend && npm install && npm run build)
```

## Run everything on a local validator

From the repo root (`R=$(pwd)`):

```sh
# 1. Validator with both programs at their fixed IDs
solana-test-validator --reset --ledger test-ledger \
  --bpf-program EX2bc6YnPEFC17AScyxfWkZoHkNWr2rKCTiCN3o9dY3a target/deploy/payment_program.so \
  --bpf-program 5mmeGwSoSPbFJQ4Rx97mteuMskYoEzzXN4gYj3vp7F8H target/deploy/mock_swap.so

# 2. In another shell: keypairs (gitignored under .anchor/) and SOL
mkdir -p .anchor/localnet
solana-keygen new --no-bip39-passphrase -o .anchor/localnet/oracle-authority.json
solana-keygen new --no-bip39-passphrase -o .anchor/localnet/e2e-merchant.json
solana-keygen new --no-bip39-passphrase -o .anchor/localnet/e2e-buyer.json
for k in ~/.config/solana/id.json .anchor/localnet/{oracle-authority,e2e-merchant,e2e-buyer}.json; do
  solana -u localhost airdrop 50 "$(solana address -k $k)"; done

# 3. Test BTC mint, oracle, pool, 10 BTC liquidity -> deployments/localnet.json
CLUSTER=localnet ORACLE_AUTHORITY_KEYPAIR=$R/.anchor/localnet/oracle-authority.json npm run setup:devnet
CLUSTER=localnet npm run sync    # copies IDLs + addresses into backend/src/generated/

# 4. Backend (port 4000)
cd backend && CLUSTER=localnet RPC_URL=http://127.0.0.1:8899 \
  PUBLIC_BASE_URL=http://localhost:4000 CORS_ORIGIN=http://localhost:3000 \
  ORACLE_AUTHORITY_SECRET="$(cat ../.anchor/localnet/oracle-authority.json)" \
  ADMIN_TOKEN=$(openssl rand -hex 24) npm run dev

# 5. Frontend (port 3000)
cd frontend && NEXT_PUBLIC_API_URL=http://localhost:4000 npm run dev

# 6. Scripted end-to-end check (register, RM 20 invoice, buyer pays, Paid, balance check)
API_URL=http://localhost:4000 MERCHANT_KEYPAIR=$R/.anchor/localnet/e2e-merchant.json \
  BUYER_KEYPAIR=$R/.anchor/localnet/e2e-buyer.json npm run smoke
```

To use a browser wallet locally, point it at the custom RPC `http://127.0.0.1:8899` and airdrop it SOL.

`npm run setup:devnet` works for both clusters (`CLUSTER=localnet|devnet`); the name is historical. Every step is idempotent, so a re-run resumes without creating duplicates.

## Deploy to devnet

This is already done for the addresses above; these steps reproduce it. Deploying both programs costs about 2.1 SOL of rent (about 4.4 SOL peak while the upload buffers exist), plus about 0.5 SOL for the oracle authority, so have about 5 devnet SOL in the deploy wallet (`~/.config/solana/id.json`).

```sh
solana config set --url devnet
solana balance                               # need ~5 SOL
solana airdrop 2                             # retry in small amounts, or use https://faucet.solana.com (Devnet)

anchor build
# one program at a time keeps the peak SOL need lower; --no-idl skips the on-chain IDL (the backend bundles it)
anchor deploy --provider.cluster devnet -p mock_swap --no-idl
anchor deploy --provider.cluster devnet -p payment_program --no-idl

# Test BTC mint, oracle (authority key at ~/.config/solana/bantai/oracle-authority.json), pool, liquidity
CLUSTER=devnet npm run setup:devnet          # writes deployments/devnet.json
CLUSTER=devnet npm run sync                  # writes backend/src/generated/devnet.json
git add deployments/devnet.json backend/src/generated   # Render builds from these
```

Then point the apps at devnet. No code changes are needed, only env:

- backend: `CLUSTER=devnet`, `RPC_URL=https://api.devnet.solana.com` (or a free Helius devnet URL), `ORACLE_AUTHORITY_SECRET` = contents of `~/.config/solana/bantai/oracle-authority.json`
- frontend: `NEXT_PUBLIC_API_URL` = the backend URL

Run the same smoke test against devnet with two funded keypairs:

```sh
API_URL=http://localhost:4000 MERCHANT_KEYPAIR=... BUYER_KEYPAIR=... npm run smoke
```

Re-run `CLUSTER=devnet npm run setup:devnet` monthly, or when `/health.oracleAuthorityLamports` drops below 50,000,000, to top up the oracle authority.

## Environment variables

Copy `backend/.env.example` to `backend/.env` and `frontend/.env.example` to `frontend/.env.local`. Never commit them.

Backend (see `backend/.env.example` for all options):

| Var | Meaning |
|---|---|
| `CLUSTER` | `devnet` (default) or `localnet`; selects `src/generated/<cluster>.json` |
| `RPC_URL` | Solana RPC URL |
| `PUBLIC_BASE_URL` | Public base URL used in `solanaPayUrl` (on Render, `RENDER_EXTERNAL_URL` is the fallback) |
| `CORS_ORIGIN` | Comma-separated allowed browser origins |
| `USD_MYR_RATE` | Fixed demo rate, default `4.4` |
| `ORACLE_AUTHORITY_SECRET` | Oracle authority secret key (JSON array or base58). Empty disables price sync. Secret. |
| `ADMIN_TOKEN` | Bearer token for `/admin/sync-prices`, ≥ 16 chars. Empty disables it. Secret. |
| `PRICE_SOURCE` | `coingecko` (default) or `pyth` |
| `PRICE_SYNC_INTERVAL_SECS`, `ON_DEMAND_REFRESH_SECS` | Sync interval (default 45) and on-demand refresh age (default 60) |

Frontend: `NEXT_PUBLIC_API_URL` only. It is inlined at build time, so redeploy after changing it.

## Hosting (Render Free + Vercel Hobby)

**Backend on Render:** New Web Service from this repo, Root Directory `backend`, Build `npm ci --include=dev && npm run build`, Start `npm start`, Health Check Path `/health`. Set `NODE_VERSION=24` plus the backend variables above (`ORACLE_AUTHORITY_SECRET` and `ADMIN_TOKEN` as secrets).

**Frontend on Vercel:** import the repo, Root Directory `frontend`, framework Next.js. Set `NEXT_PUBLIC_API_URL=https://<service>.onrender.com` for Production and Preview. After the first deploy, add the Vercel origin to Render's `CORS_ORIGIN`.

**Keep-alive:** Render Free sleeps after 15 minutes idle and takes about a minute to wake, which would time out a phone wallet. Add a free cron-job.org job that requests `https://<service>.onrender.com/health` every 10 minutes, and open `/health` once before a demo. The backend also refreshes prices on demand after a wake.

**Solana Pay needs public HTTPS.** Phone wallets fetch `PUBLIC_BASE_URL/pay/<pda>` themselves, so the backend must be reachable over HTTPS. For a local backend, run `cloudflared tunnel --url http://localhost:4000` and set `PUBLIC_BASE_URL` to the tunnel URL. A browser wallet on the checkout page works with localhost.

## Demo outline (under 3 minutes)

1. (0:00) Pitch: price in MYR, pay in SOL, merchant gets BTC, one atomic transaction.
2. (0:20) Dashboard: connect the merchant wallet, register as merchant.
3. (0:40) Type RM 20, show the live quote (USD, BTC, SOL estimate, price source label), create the invoice.
4. (1:10) Checkout page: QR and countdown. Buyer scans with a phone wallet (or uses the browser wallet button) and approves.
5. (1:50) Checkout flips to Paid. Open the transaction in Explorer: SOL to the pool, test BTC to the merchant, invoice Paid.
6. (2:20) Show a failed case (pay twice, or cancel an invoice) and the "what is mocked" disclosure.

Demo: link TBD. Video: link TBD.

## What is mocked and limitations

- **Mock swap.** The pool is our own program with liquidity we minted, not a real DEX. No Jupiter routing.
- **Test BTC.** "BTC" is a test SPL token (8 decimals) minted by the setup script. It has no value.
- **Admin-synced oracle.** Prices are written into our own oracle account by the backend's oracle authority key from CoinGecko. Nothing on-chain proves where they came from. If the sync stops, the oracle goes stale and payments fail with `StaleOracle` instead of using old prices.
- **Fixed MYR rate.** USD/MYR is a fixed env value (default 4.4), not a live rate.
- **Devnet / local only.** Not for mainnet or real money.
- **Legal.** Cryptocurrencies are not legal tender in Malaysia (Bank Negara Malaysia). This is a technical demo, not a payment service.
- Invoices expire; one QR per sale; no refunds.

## Future work

- Static merchant QR (stateless invoices) instead of one QR per sale
- Real swap routing (Jupiter) and a real wrapped-BTC mint
- On-chain price feed instead of an admin-synced oracle; live MYR rate
- Refunds, split payouts, receipt NFTs

## Libraries

- Programs: `anchor-lang` / `anchor-spl` 1.2.2
- Backend, scripts, tests: `@anchor-lang/core` 1.2.2, `@solana/web3.js` 1.99.0, `@solana/spl-token`, Express 5, vitest; litesvm + mocha/ts-mocha for program tests
- Frontend: `@solana/wallet-adapter-react` / `-react-ui` / `-base`, `qrcode.react`; `@solana/web3.js` only to deserialize and serialize transactions

## License

MIT
