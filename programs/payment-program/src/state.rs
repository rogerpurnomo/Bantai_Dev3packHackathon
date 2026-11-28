use anchor_lang::prelude::*;

pub const MERCHANT_SEED: &[u8] = b"merchant";
pub const INVOICE_SEED: &[u8] = b"invoice";

/// Invoice lifetime: 15 minutes.
pub const INVOICE_TTL_SECS: i64 = 900;
/// Maximum merchant slippage: 10%.
pub const MAX_SLIPPAGE_BPS: u16 = 1000;
pub const BPS_DENOMINATOR: u128 = 10_000;
/// Payout mint (test BTC) decimals.
pub const PAYOUT_DECIMALS: u8 = 8;

/// PDA `[b"merchant", owner]`.
#[account]
#[derive(InitSpace)]
pub struct Merchant {
    pub owner: Pubkey,
    /// Test BTC mint.
    pub payout_mint: Pubkey,
    pub default_slippage_bps: u16,
    pub bump: u8,
}

/// "Expired" is derived off-chain from `expires_at`.
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, InitSpace, Debug)]
pub enum InvoiceStatus {
    Pending,
    Paid,
    Cancelled,
}

/// PDA `[b"invoice", merchant, reference]`.
#[account]
#[derive(InitSpace)]
pub struct Invoice {
    /// MUST stay the first field: the backend filters with memcmp at offset 8.
    pub merchant: Pubkey,
    pub reference: Pubkey,
    /// MYR x 100.
    pub myr_sen: u64,
    /// USD x 100.
    pub usd_cents: u64,
    /// Test-BTC base units (8 decimals).
    pub btc_amount: u64,
    pub slippage_bps: u16,
    pub created_at: i64,
    pub expires_at: i64,
    pub status: InvoiceStatus,
    pub bump: u8,
}
