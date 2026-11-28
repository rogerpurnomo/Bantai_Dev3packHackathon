use anchor_lang::prelude::*;

#[error_code]
pub enum MockSwapError {
    #[msg("Only the oracle authority can update prices")]
    Unauthorized,
    #[msg("Oracle prices must be positive and expo within [-12, 0]")]
    InvalidPrice,
    #[msg("Oracle max age must be between 60 and 86400 seconds")]
    InvalidMaxAge,
    #[msg("Oracle price is stale")]
    StaleOracle,
    #[msg("Arithmetic overflow")]
    MathOverflow,
    #[msg("Required SOL input exceeds max_lamports_in")]
    MaxInputExceeded,
    #[msg("Pool vault has insufficient BTC liquidity")]
    InsufficientLiquidity,
    #[msg("Mint does not match the pool's BTC mint or has wrong decimals")]
    InvalidMint,
    #[msg("Vault does not match the pool")]
    InvalidVault,
    #[msg("Oracle does not match the pool")]
    InvalidOracle,
    #[msg("Amount must be greater than zero")]
    InvalidAmount,
}
