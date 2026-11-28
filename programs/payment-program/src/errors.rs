use anchor_lang::prelude::*;

#[error_code]
pub enum PaymentError {
    #[msg("Signer is not the merchant owner")]
    Unauthorized,
    #[msg("Slippage must be at most 1000 bps")]
    InvalidSlippage,
    #[msg("Amount must be greater than zero")]
    InvalidAmount,
    #[msg("Mint must be the merchant's 8-decimal payout mint")]
    InvalidMint,
    #[msg("Merchant account does not match the invoice")]
    InvalidMerchant,
    #[msg("Destination is not the merchant's associated token account")]
    InvalidMerchantAta,
    #[msg("Reference does not match the invoice")]
    InvalidReference,
    #[msg("Invoice is not pending")]
    InvoiceNotPending,
    #[msg("Invoice has expired")]
    InvoiceExpired,
    #[msg("Merchant received less than the slippage floor")]
    InsufficientOutput,
    #[msg("Arithmetic overflow")]
    MathOverflow,
}
