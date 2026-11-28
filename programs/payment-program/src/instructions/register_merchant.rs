use anchor_lang::prelude::*;
use anchor_spl::token::Mint;

use crate::{errors::PaymentError, state::*};

#[derive(Accounts)]
pub struct RegisterMerchant<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,

    /// `init` makes a second registration for the same owner fail ("already in use").
    #[account(
        init,
        payer = owner,
        space = 8 + Merchant::INIT_SPACE,
        seeds = [MERCHANT_SEED, owner.key().as_ref()],
        bump
    )]
    pub merchant: Account<'info, Merchant>,

    #[account(constraint = payout_mint.decimals == PAYOUT_DECIMALS @ PaymentError::InvalidMint)]
    pub payout_mint: Account<'info, Mint>,

    pub system_program: Program<'info, System>,
}

pub fn handle_register_merchant(
    ctx: Context<RegisterMerchant>,
    default_slippage_bps: u16,
) -> Result<()> {
    require!(
        default_slippage_bps <= MAX_SLIPPAGE_BPS,
        PaymentError::InvalidSlippage
    );

    let merchant = &mut ctx.accounts.merchant;
    merchant.owner = ctx.accounts.owner.key();
    merchant.payout_mint = ctx.accounts.payout_mint.key();
    merchant.default_slippage_bps = default_slippage_bps;
    merchant.bump = ctx.bumps.merchant;
    Ok(())
}
