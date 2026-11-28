use anchor_lang::prelude::*;
use anchor_spl::token::{Mint, Token, TokenAccount};

use crate::{errors::MockSwapError, state::*};

#[derive(Accounts)]
pub struct InitializePool<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,

    #[account(constraint = btc_mint.decimals == BTC_DECIMALS @ MockSwapError::InvalidMint)]
    pub btc_mint: Account<'info, Mint>,

    #[account(seeds = [ORACLE_SEED], bump = oracle.bump)]
    pub oracle: Account<'info, Oracle>,

    #[account(
        init,
        payer = authority,
        space = 8 + Pool::INIT_SPACE,
        seeds = [POOL_SEED, btc_mint.key().as_ref()],
        bump
    )]
    pub pool: Account<'info, Pool>,

    #[account(
        init,
        payer = authority,
        seeds = [VAULT_SEED, pool.key().as_ref()],
        bump,
        token::mint = btc_mint,
        token::authority = pool
    )]
    pub btc_vault: Account<'info, TokenAccount>,

    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

pub fn handle_initialize_pool(ctx: Context<InitializePool>) -> Result<()> {
    let pool = &mut ctx.accounts.pool;
    pool.authority = ctx.accounts.authority.key();
    pool.btc_mint = ctx.accounts.btc_mint.key();
    pool.btc_vault = ctx.accounts.btc_vault.key();
    pool.oracle = ctx.accounts.oracle.key();
    pool.bump = ctx.bumps.pool;
    pool.vault_bump = ctx.bumps.btc_vault;
    Ok(())
}
