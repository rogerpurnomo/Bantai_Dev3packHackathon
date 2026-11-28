use anchor_lang::prelude::*;
use anchor_lang::system_program;
use anchor_spl::token::{self, Mint, Token, TokenAccount, TransferChecked};

use crate::{errors::MockSwapError, events::SwapEvent, state::*};

/// Account order is part of the interface: payment-program's CPI passes the
/// accounts in this same order.
#[derive(Accounts)]
pub struct SwapSolForExactBtc<'info> {
    #[account(mut)]
    pub buyer: Signer<'info>,

    #[account(seeds = [ORACLE_SEED], bump = oracle.bump)]
    pub oracle: Account<'info, Oracle>,

    #[account(
        mut,
        seeds = [POOL_SEED, pool.btc_mint.as_ref()],
        bump = pool.bump,
        has_one = oracle @ MockSwapError::InvalidOracle,
        has_one = btc_vault @ MockSwapError::InvalidVault,
        has_one = btc_mint @ MockSwapError::InvalidMint
    )]
    pub pool: Account<'info, Pool>,

    #[account(mut)]
    pub btc_vault: Account<'info, TokenAccount>,

    pub btc_mint: Account<'info, Mint>,

    #[account(
        mut,
        constraint = destination.mint == pool.btc_mint @ MockSwapError::InvalidMint
    )]
    pub destination: Account<'info, TokenAccount>,

    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

/// lamports_in = ceil(btc_out * btc_usd * 10^9 / (sol_usd * 10^8))
///             = ceil(btc_out * btc_usd * 10 / sol_usd)
/// Both prices share one exponent, so it cancels. All steps are checked u128.
pub fn lamports_for_btc(btc_out: u64, sol_usd: u64, btc_usd: u64) -> Result<u64> {
    let num = (btc_out as u128)
        .checked_mul(btc_usd as u128)
        .ok_or(MockSwapError::MathOverflow)?
        .checked_mul(10)
        .ok_or(MockSwapError::MathOverflow)?;
    let sol = sol_usd as u128;
    let lamports = num
        .checked_add(sol.checked_sub(1).ok_or(MockSwapError::MathOverflow)?)
        .ok_or(MockSwapError::MathOverflow)?
        .checked_div(sol)
        .ok_or(MockSwapError::MathOverflow)?;
    u64::try_from(lamports).map_err(|_| error!(MockSwapError::MathOverflow))
}

pub fn handle_swap_sol_for_exact_btc(
    ctx: Context<SwapSolForExactBtc>,
    btc_out: u64,
    max_lamports_in: u64,
) -> Result<()> {
    // 1. amount
    require!(btc_out > 0, MockSwapError::InvalidAmount);

    // 2. oracle sanity and staleness
    let now = Clock::get()?.unix_timestamp;
    let oracle = &ctx.accounts.oracle;
    require!(
        oracle.sol_usd > 0 && oracle.btc_usd > 0,
        MockSwapError::InvalidPrice
    );
    let age = now
        .checked_sub(oracle.updated_at)
        .ok_or(MockSwapError::MathOverflow)?;
    require!(age <= oracle.max_age_secs, MockSwapError::StaleOracle);

    // 3. price
    let lamports_in = lamports_for_btc(btc_out, oracle.sol_usd, oracle.btc_usd)?;
    require!(lamports_in > 0, MockSwapError::InvalidAmount);

    // 4. buyer's ceiling
    require!(
        lamports_in <= max_lamports_in,
        MockSwapError::MaxInputExceeded
    );

    // 5. liquidity
    require!(
        ctx.accounts.btc_vault.amount >= btc_out,
        MockSwapError::InsufficientLiquidity
    );

    // 6. SOL: buyer -> pool PDA
    system_program::transfer(
        CpiContext::new(
            system_program::ID,
            system_program::Transfer {
                from: ctx.accounts.buyer.to_account_info(),
                to: ctx.accounts.pool.to_account_info(),
            },
        ),
        lamports_in,
    )?;

    // 7. BTC: vault -> destination, signed by the pool PDA
    let btc_mint_key = ctx.accounts.btc_mint.key();
    let pool_bump = [ctx.accounts.pool.bump];
    let signer_seeds: &[&[&[u8]]] = &[&[POOL_SEED, btc_mint_key.as_ref(), &pool_bump]];
    token::transfer_checked(
        CpiContext::new_with_signer(
            token::ID,
            TransferChecked {
                from: ctx.accounts.btc_vault.to_account_info(),
                mint: ctx.accounts.btc_mint.to_account_info(),
                to: ctx.accounts.destination.to_account_info(),
                authority: ctx.accounts.pool.to_account_info(),
            },
            signer_seeds,
        ),
        btc_out,
        BTC_DECIMALS,
    )?;

    // 8. event
    emit!(SwapEvent {
        buyer: ctx.accounts.buyer.key(),
        destination: ctx.accounts.destination.key(),
        btc_out,
        lamports_in,
        sol_usd: oracle.sol_usd,
        btc_usd: oracle.btc_usd,
        expo: oracle.expo,
        ts: now,
    });
    Ok(())
}
