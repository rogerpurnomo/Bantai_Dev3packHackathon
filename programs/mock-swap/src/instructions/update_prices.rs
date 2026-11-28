use anchor_lang::prelude::*;

use crate::{errors::MockSwapError, state::*};

#[derive(Accounts)]
pub struct UpdatePrices<'info> {
    pub authority: Signer<'info>,

    #[account(
        mut,
        seeds = [ORACLE_SEED],
        bump = oracle.bump,
        has_one = authority @ MockSwapError::Unauthorized
    )]
    pub oracle: Account<'info, Oracle>,
}

pub fn handle_update_prices(ctx: Context<UpdatePrices>, sol_usd: u64, btc_usd: u64) -> Result<()> {
    require!(sol_usd > 0 && btc_usd > 0, MockSwapError::InvalidPrice);

    let oracle = &mut ctx.accounts.oracle;
    oracle.sol_usd = sol_usd;
    oracle.btc_usd = btc_usd;
    oracle.updated_at = Clock::get()?.unix_timestamp;
    Ok(())
}
