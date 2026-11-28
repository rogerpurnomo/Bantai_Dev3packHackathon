//! Bantai payment program (devnet).
//!
//! Merchants register once, create MYR-priced invoices keyed by a random
//! `reference` pubkey, and buyers pay them in SOL. `pay_invoice` CPIs
//! mock-swap so the merchant receives the invoice's exact test-BTC amount in
//! the same transaction; only that path marks an invoice Paid.

pub mod errors;
pub mod events;
pub mod instructions;
pub mod state;

use anchor_lang::prelude::*;

pub use errors::*;
pub use events::*;
pub use instructions::*;
pub use state::*;

declare_id!("EX2bc6YnPEFC17AScyxfWkZoHkNWr2rKCTiCN3o9dY3a");

#[program]
pub mod payment_program {
    use super::*;

    pub fn register_merchant(
        ctx: Context<RegisterMerchant>,
        default_slippage_bps: u16,
    ) -> Result<()> {
        instructions::register_merchant::handle_register_merchant(ctx, default_slippage_bps)
    }

    pub fn create_invoice(
        ctx: Context<CreateInvoice>,
        myr_sen: u64,
        usd_cents: u64,
        btc_amount: u64,
    ) -> Result<()> {
        instructions::create_invoice::handle_create_invoice(ctx, myr_sen, usd_cents, btc_amount)
    }

    pub fn pay_invoice(ctx: Context<PayInvoice>, max_lamports_in: u64) -> Result<()> {
        instructions::pay_invoice::handle_pay_invoice(ctx, max_lamports_in)
    }

    pub fn cancel_invoice(ctx: Context<CancelInvoice>) -> Result<()> {
        instructions::cancel_invoice::handle_cancel_invoice(ctx)
    }
}
