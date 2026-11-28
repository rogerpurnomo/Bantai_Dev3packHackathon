use anchor_lang::prelude::*;

use crate::{errors::PaymentError, state::*};

#[derive(Accounts)]
pub struct CancelInvoice<'info> {
    pub owner: Signer<'info>,

    #[account(
        seeds = [MERCHANT_SEED, merchant.owner.as_ref()],
        bump = merchant.bump,
        has_one = owner @ PaymentError::Unauthorized
    )]
    pub merchant: Account<'info, Merchant>,

    #[account(
        mut,
        seeds = [INVOICE_SEED, invoice.merchant.as_ref(), invoice.reference.as_ref()],
        bump = invoice.bump,
        has_one = merchant @ PaymentError::InvalidMerchant
    )]
    pub invoice: Account<'info, Invoice>,
}

/// Cancelling an expired-but-Pending invoice is allowed on-chain (harmless).
pub fn handle_cancel_invoice(ctx: Context<CancelInvoice>) -> Result<()> {
    let invoice = &mut ctx.accounts.invoice;
    require!(
        invoice.status == InvoiceStatus::Pending,
        PaymentError::InvoiceNotPending
    );
    invoice.status = InvoiceStatus::Cancelled;
    Ok(())
}
