use anchor_lang::prelude::*;

use crate::{errors::PaymentError, events::InvoiceCreated, state::*};

#[derive(Accounts)]
pub struct CreateInvoice<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,

    /// Seeds come from `merchant.owner` so a non-owner signer gets `Unauthorized`
    /// from `has_one`, not a generic seeds error.
    #[account(
        seeds = [MERCHANT_SEED, merchant.owner.as_ref()],
        bump = merchant.bump,
        has_one = owner @ PaymentError::Unauthorized
    )]
    pub merchant: Account<'info, Merchant>,

    /// CHECK: any pubkey; used only as a PDA seed and stored on the invoice.
    pub reference: UncheckedAccount<'info>,

    #[account(
        init,
        payer = owner,
        space = 8 + Invoice::INIT_SPACE,
        seeds = [INVOICE_SEED, merchant.key().as_ref(), reference.key().as_ref()],
        bump
    )]
    pub invoice: Account<'info, Invoice>,

    pub system_program: Program<'info, System>,
}

pub fn handle_create_invoice(
    ctx: Context<CreateInvoice>,
    myr_sen: u64,
    usd_cents: u64,
    btc_amount: u64,
) -> Result<()> {
    require!(
        myr_sen > 0 && usd_cents > 0 && btc_amount > 0,
        PaymentError::InvalidAmount
    );

    let now = Clock::get()?.unix_timestamp;
    let expires_at = now
        .checked_add(INVOICE_TTL_SECS)
        .ok_or(PaymentError::MathOverflow)?;

    let invoice = &mut ctx.accounts.invoice;
    invoice.merchant = ctx.accounts.merchant.key();
    invoice.reference = ctx.accounts.reference.key();
    invoice.myr_sen = myr_sen;
    invoice.usd_cents = usd_cents;
    invoice.btc_amount = btc_amount;
    invoice.slippage_bps = ctx.accounts.merchant.default_slippage_bps;
    invoice.created_at = now;
    invoice.expires_at = expires_at;
    invoice.status = InvoiceStatus::Pending;
    invoice.bump = ctx.bumps.invoice;

    emit!(InvoiceCreated {
        invoice: invoice.key(),
        merchant: invoice.merchant,
        reference: invoice.reference,
        myr_sen,
        btc_amount,
        expires_at,
    });
    Ok(())
}
