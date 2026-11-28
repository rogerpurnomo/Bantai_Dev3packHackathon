use anchor_lang::prelude::*;

#[event]
pub struct InvoiceCreated {
    pub invoice: Pubkey,
    pub merchant: Pubkey,
    pub reference: Pubkey,
    pub myr_sen: u64,
    pub btc_amount: u64,
    pub expires_at: i64,
}

#[event]
pub struct PaymentEvent {
    pub invoice: Pubkey,
    pub merchant: Pubkey,
    pub buyer: Pubkey,
    pub reference: Pubkey,
    pub myr_sen: u64,
    pub usd_cents: u64,
    pub btc_amount: u64,
    pub lamports_paid: u64,
    pub paid_at: i64,
}
