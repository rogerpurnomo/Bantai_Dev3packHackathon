use anchor_lang::prelude::*;
use anchor_spl::associated_token::get_associated_token_address;
use anchor_spl::token::{Mint, Token, TokenAccount};
use mock_swap::program::MockSwap;

use crate::{errors::PaymentError, events::PaymentEvent, state::*};

#[derive(Accounts)]
pub struct PayInvoice<'info> {
    /// Fee payer and SOL source.
    #[account(mut)]
    pub buyer: Signer<'info>,

    #[account(
        mut,
        seeds = [INVOICE_SEED, invoice.merchant.as_ref(), invoice.reference.as_ref()],
        bump = invoice.bump
    )]
    pub invoice: Account<'info, Invoice>,

    #[account(address = invoice.merchant @ PaymentError::InvalidMerchant)]
    pub merchant: Account<'info, Merchant>,

    #[account(
        mut,
        constraint = merchant_btc_ata.key()
            == get_associated_token_address(&merchant.owner, &merchant.payout_mint)
            @ PaymentError::InvalidMerchantAta
    )]
    pub merchant_btc_ata: Account<'info, TokenAccount>,

    #[account(address = merchant.payout_mint @ PaymentError::InvalidMint)]
    pub btc_mint: Account<'info, Mint>,

    /// CHECK: address constraint against invoice.reference; read-only, not a signer.
    #[account(address = invoice.reference @ PaymentError::InvalidReference)]
    pub reference: UncheckedAccount<'info>,

    /// CHECK: forwarded to mock-swap, which validates seeds, has_one links and types itself.
    pub oracle: UncheckedAccount<'info>,

    /// CHECK: forwarded to mock-swap, which validates seeds, has_one links and types itself.
    #[account(mut)]
    pub pool: UncheckedAccount<'info>,

    /// CHECK: forwarded to mock-swap, which validates seeds, has_one links and types itself.
    #[account(mut)]
    pub btc_vault: UncheckedAccount<'info>,

    pub mock_swap_program: Program<'info, MockSwap>,
    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

pub fn handle_pay_invoice(ctx: Context<PayInvoice>, max_lamports_in: u64) -> Result<()> {
    let accounts = ctx.accounts;

    // 1. at most one payment
    require!(
        accounts.invoice.status == InvoiceStatus::Pending,
        PaymentError::InvoiceNotPending
    );

    // 2. expiry (authoritative)
    let now = Clock::get()?.unix_timestamp;
    require!(
        now < accounts.invoice.expires_at,
        PaymentError::InvoiceExpired
    );

    // 3. snapshots
    let ata_before = accounts.merchant_btc_ata.amount;
    let buyer_before = accounts.buyer.lamports();
    let btc_amount = accounts.invoice.btc_amount;

    // 4. swap SOL -> exact BTC into the merchant's ATA
    mock_swap::cpi::swap_sol_for_exact_btc(
        CpiContext::new(
            mock_swap::ID,
            mock_swap::cpi::accounts::SwapSolForExactBtc {
                buyer: accounts.buyer.to_account_info(),
                oracle: accounts.oracle.to_account_info(),
                pool: accounts.pool.to_account_info(),
                btc_vault: accounts.btc_vault.to_account_info(),
                btc_mint: accounts.btc_mint.to_account_info(),
                destination: accounts.merchant_btc_ata.to_account_info(),
                token_program: accounts.token_program.to_account_info(),
                system_program: accounts.system_program.to_account_info(),
            },
        ),
        btc_amount,
        max_lamports_in,
    )?;

    // 5. verify what the merchant actually received
    accounts.merchant_btc_ata.reload()?;
    let increase = accounts
        .merchant_btc_ata
        .amount
        .checked_sub(ata_before)
        .ok_or(PaymentError::MathOverflow)?;

    // 6. slippage floor (floor division)
    let keep = BPS_DENOMINATOR
        .checked_sub(accounts.invoice.slippage_bps as u128)
        .ok_or(PaymentError::MathOverflow)?;
    let min_out = (btc_amount as u128)
        .checked_mul(keep)
        .ok_or(PaymentError::MathOverflow)?
        .checked_div(BPS_DENOMINATOR)
        .ok_or(PaymentError::MathOverflow)?;
    require!(
        (increase as u128) >= min_out,
        PaymentError::InsufficientOutput
    );

    // 7. SOL actually paid by the buyer inside this instruction
    let lamports_paid = buyer_before
        .checked_sub(accounts.buyer.lamports())
        .ok_or(PaymentError::MathOverflow)?;

    // 8. mark Paid
    let invoice = &mut accounts.invoice;
    invoice.status = InvoiceStatus::Paid;

    // 9. event
    emit!(PaymentEvent {
        invoice: invoice.key(),
        merchant: invoice.merchant,
        buyer: accounts.buyer.key(),
        reference: invoice.reference,
        myr_sen: invoice.myr_sen,
        usd_cents: invoice.usd_cents,
        btc_amount,
        lamports_paid,
        paid_at: now,
    });
    Ok(())
}
