//! Bantai mock swap (devnet only).
//!
//! Holds an admin-synced SOL/USD + BTC/USD oracle and a pool of a test-BTC SPL
//! token. `swap_sol_for_exact_btc` takes SOL from the buyer at the oracle price
//! and sends exactly `btc_out` test BTC to the destination token account.

pub mod errors;
pub mod events;
pub mod instructions;
pub mod state;

use anchor_lang::prelude::*;

pub use errors::*;
pub use events::*;
pub use instructions::*;
pub use state::*;

declare_id!("5mmeGwSoSPbFJQ4Rx97mteuMskYoEzzXN4gYj3vp7F8H");

#[program]
pub mod mock_swap {
    use super::*;

    pub fn initialize_oracle(
        ctx: Context<InitializeOracle>,
        sol_usd: u64,
        btc_usd: u64,
        expo: i32,
        max_age_secs: i64,
    ) -> Result<()> {
        instructions::initialize_oracle::handle_initialize_oracle(
            ctx,
            sol_usd,
            btc_usd,
            expo,
            max_age_secs,
        )
    }

    pub fn update_prices(ctx: Context<UpdatePrices>, sol_usd: u64, btc_usd: u64) -> Result<()> {
        instructions::update_prices::handle_update_prices(ctx, sol_usd, btc_usd)
    }

    pub fn initialize_pool(ctx: Context<InitializePool>) -> Result<()> {
        instructions::initialize_pool::handle_initialize_pool(ctx)
    }

    pub fn swap_sol_for_exact_btc(
        ctx: Context<SwapSolForExactBtc>,
        btc_out: u64,
        max_lamports_in: u64,
    ) -> Result<()> {
        instructions::swap::handle_swap_sol_for_exact_btc(ctx, btc_out, max_lamports_in)
    }
}
