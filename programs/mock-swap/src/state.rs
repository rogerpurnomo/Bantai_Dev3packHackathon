use anchor_lang::prelude::*;

pub const ORACLE_SEED: &[u8] = b"oracle";
pub const POOL_SEED: &[u8] = b"pool";
pub const VAULT_SEED: &[u8] = b"vault";

/// Test BTC uses 8 decimals, like real BTC.
pub const BTC_DECIMALS: u8 = 8;

pub const MIN_EXPO: i32 = -12;
pub const MAX_EXPO: i32 = 0;
pub const MIN_MAX_AGE_SECS: i64 = 60;
pub const MAX_MAX_AGE_SECS: i64 = 86_400;

/// Singleton price oracle, PDA `[b"oracle"]`.
#[account]
#[derive(InitSpace)]
pub struct Oracle {
    /// Only signer allowed to update prices.
    pub authority: Pubkey,
    /// SOL/USD price scaled by 10^-expo.
    pub sol_usd: u64,
    /// BTC/USD price scaled by 10^-expo.
    pub btc_usd: u64,
    /// Shared exponent for both prices, fixed at init.
    pub expo: i32,
    /// Clock unix_timestamp of the last init/update.
    pub updated_at: i64,
    /// Staleness limit enforced by swap.
    pub max_age_secs: i64,
    pub bump: u8,
}

/// Test-BTC liquidity pool, PDA `[b"pool", btc_mint]`. Swap SOL is credited
/// as lamports to this account.
#[account]
#[derive(InitSpace)]
pub struct Pool {
    /// Initializer (informational; no privileged pool instruction exists).
    pub authority: Pubkey,
    pub btc_mint: Pubkey,
    /// SPL token account PDA `[b"vault", pool]`, authority = pool.
    pub btc_vault: Pubkey,
    pub oracle: Pubkey,
    pub bump: u8,
    pub vault_bump: u8,
}
