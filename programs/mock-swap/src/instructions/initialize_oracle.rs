use anchor_lang::prelude::*;

use crate::{errors::MockSwapError, state::*};

#[derive(Accounts)]
pub struct InitializeOracle<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,

    #[account(
        init,
        payer = authority,
        space = 8 + Oracle::INIT_SPACE,
        seeds = [ORACLE_SEED],
        bump
    )]
    pub oracle: Account<'info, Oracle>,

    pub system_program: Program<'info, System>,
}

/// Accepted risk (design §4.2): the first caller becomes the oracle authority.
/// setup-devnet calls this right after deploy and verifies the authority on re-runs.
pub fn handle_initialize_oracle(
    ctx: Context<InitializeOracle>,
    sol_usd: u64,
    btc_usd: u64,
    expo: i32,
    max_age_secs: i64,
) -> Result<()> {
    require!(sol_usd > 0 && btc_usd > 0, MockSwapError::InvalidPrice);
    require!(
        (MIN_EXPO..=MAX_EXPO).contains(&expo),
        MockSwapError::InvalidPrice
    );
    require!(
        (MIN_MAX_AGE_SECS..=MAX_MAX_AGE_SECS).contains(&max_age_secs),
        MockSwapError::InvalidMaxAge
    );

    let oracle = &mut ctx.accounts.oracle;
    oracle.authority = ctx.accounts.authority.key();
    oracle.sol_usd = sol_usd;
    oracle.btc_usd = btc_usd;
    oracle.expo = expo;
    oracle.updated_at = Clock::get()?.unix_timestamp;
    oracle.max_age_secs = max_age_secs;
    oracle.bump = ctx.bumps.oracle;
    Ok(())
}
