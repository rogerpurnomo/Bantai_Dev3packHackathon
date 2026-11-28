use anchor_lang::prelude::*;

#[event]
pub struct SwapEvent {
    pub buyer: Pubkey,
    pub destination: Pubkey,
    pub btc_out: u64,
    pub lamports_in: u64,
    pub sol_usd: u64,
    pub btc_usd: u64,
    pub expo: i32,
    pub ts: i64,
}
