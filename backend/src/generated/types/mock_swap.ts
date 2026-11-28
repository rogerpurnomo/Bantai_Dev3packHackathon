/**
 * Program IDL in camelCase format in order to be used in JS/TS.
 *
 * Note that this is only a type helper and is not the actual IDL. The original
 * IDL can be found at `target/idl/mock_swap.json`.
 */
export type MockSwap = {
  "address": "5mmeGwSoSPbFJQ4Rx97mteuMskYoEzzXN4gYj3vp7F8H",
  "metadata": {
    "name": "mockSwap",
    "version": "0.1.0",
    "spec": "0.1.0",
    "description": "Bantai devnet mock swap: admin-synced SOL/BTC oracle and a test-BTC liquidity pool"
  },
  "instructions": [
    {
      "name": "initializeOracle",
      "discriminator": [
        144,
        223,
        131,
        120,
        196,
        253,
        181,
        99
      ],
      "accounts": [
        {
          "name": "authority",
          "writable": true,
          "signer": true
        },
        {
          "name": "oracle",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  111,
                  114,
                  97,
                  99,
                  108,
                  101
                ]
              }
            ]
          }
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "solUsd",
          "type": "u64"
        },
        {
          "name": "btcUsd",
          "type": "u64"
        },
        {
          "name": "expo",
          "type": "i32"
        },
        {
          "name": "maxAgeSecs",
          "type": "i64"
        }
      ]
    },
    {
      "name": "initializePool",
      "discriminator": [
        95,
        180,
        10,
        172,
        84,
        174,
        232,
        40
      ],
      "accounts": [
        {
          "name": "authority",
          "writable": true,
          "signer": true
        },
        {
          "name": "btcMint"
        },
        {
          "name": "oracle",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  111,
                  114,
                  97,
                  99,
                  108,
                  101
                ]
              }
            ]
          }
        },
        {
          "name": "pool",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  111,
                  111,
                  108
                ]
              },
              {
                "kind": "account",
                "path": "btcMint"
              }
            ]
          }
        },
        {
          "name": "btcVault",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  118,
                  97,
                  117,
                  108,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "pool"
              }
            ]
          }
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": []
    },
    {
      "name": "swapSolForExactBtc",
      "discriminator": [
        153,
        244,
        194,
        206,
        95,
        44,
        116,
        247
      ],
      "accounts": [
        {
          "name": "buyer",
          "writable": true,
          "signer": true
        },
        {
          "name": "oracle",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  111,
                  114,
                  97,
                  99,
                  108,
                  101
                ]
              }
            ]
          },
          "relations": [
            "pool"
          ]
        },
        {
          "name": "pool",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  111,
                  111,
                  108
                ]
              },
              {
                "kind": "account",
                "path": "pool.btcMint",
                "account": "pool"
              }
            ]
          }
        },
        {
          "name": "btcVault",
          "writable": true,
          "relations": [
            "pool"
          ]
        },
        {
          "name": "btcMint",
          "relations": [
            "pool"
          ]
        },
        {
          "name": "destination",
          "writable": true
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "btcOut",
          "type": "u64"
        },
        {
          "name": "maxLamportsIn",
          "type": "u64"
        }
      ]
    },
    {
      "name": "updatePrices",
      "discriminator": [
        62,
        161,
        234,
        136,
        106,
        26,
        18,
        160
      ],
      "accounts": [
        {
          "name": "authority",
          "signer": true,
          "relations": [
            "oracle"
          ]
        },
        {
          "name": "oracle",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  111,
                  114,
                  97,
                  99,
                  108,
                  101
                ]
              }
            ]
          }
        }
      ],
      "args": [
        {
          "name": "solUsd",
          "type": "u64"
        },
        {
          "name": "btcUsd",
          "type": "u64"
        }
      ]
    }
  ],
  "accounts": [
    {
      "name": "oracle",
      "discriminator": [
        139,
        194,
        131,
        179,
        140,
        179,
        229,
        244
      ]
    },
    {
      "name": "pool",
      "discriminator": [
        241,
        154,
        109,
        4,
        17,
        177,
        109,
        188
      ]
    }
  ],
  "events": [
    {
      "name": "swapEvent",
      "discriminator": [
        64,
        198,
        205,
        232,
        38,
        8,
        113,
        226
      ]
    }
  ],
  "errors": [
    {
      "code": 6000,
      "name": "unauthorized",
      "msg": "Only the oracle authority can update prices"
    },
    {
      "code": 6001,
      "name": "invalidPrice",
      "msg": "Oracle prices must be positive and expo within [-12, 0]"
    },
    {
      "code": 6002,
      "name": "invalidMaxAge",
      "msg": "Oracle max age must be between 60 and 86400 seconds"
    },
    {
      "code": 6003,
      "name": "staleOracle",
      "msg": "Oracle price is stale"
    },
    {
      "code": 6004,
      "name": "mathOverflow",
      "msg": "Arithmetic overflow"
    },
    {
      "code": 6005,
      "name": "maxInputExceeded",
      "msg": "Required SOL input exceeds max_lamports_in"
    },
    {
      "code": 6006,
      "name": "insufficientLiquidity",
      "msg": "Pool vault has insufficient BTC liquidity"
    },
    {
      "code": 6007,
      "name": "invalidMint",
      "msg": "Mint does not match the pool's BTC mint or has wrong decimals"
    },
    {
      "code": 6008,
      "name": "invalidVault",
      "msg": "Vault does not match the pool"
    },
    {
      "code": 6009,
      "name": "invalidOracle",
      "msg": "Oracle does not match the pool"
    },
    {
      "code": 6010,
      "name": "invalidAmount",
      "msg": "Amount must be greater than zero"
    }
  ],
  "types": [
    {
      "name": "oracle",
      "docs": [
        "Singleton price oracle, PDA `[b\"oracle\"]`."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "authority",
            "docs": [
              "Only signer allowed to update prices."
            ],
            "type": "pubkey"
          },
          {
            "name": "solUsd",
            "docs": [
              "SOL/USD price scaled by 10^-expo."
            ],
            "type": "u64"
          },
          {
            "name": "btcUsd",
            "docs": [
              "BTC/USD price scaled by 10^-expo."
            ],
            "type": "u64"
          },
          {
            "name": "expo",
            "docs": [
              "Shared exponent for both prices, fixed at init."
            ],
            "type": "i32"
          },
          {
            "name": "updatedAt",
            "docs": [
              "Clock unix_timestamp of the last init/update."
            ],
            "type": "i64"
          },
          {
            "name": "maxAgeSecs",
            "docs": [
              "Staleness limit enforced by swap."
            ],
            "type": "i64"
          },
          {
            "name": "bump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "pool",
      "docs": [
        "Test-BTC liquidity pool, PDA `[b\"pool\", btc_mint]`. Swap SOL is credited",
        "as lamports to this account."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "authority",
            "docs": [
              "Initializer (informational; no privileged pool instruction exists)."
            ],
            "type": "pubkey"
          },
          {
            "name": "btcMint",
            "type": "pubkey"
          },
          {
            "name": "btcVault",
            "docs": [
              "SPL token account PDA `[b\"vault\", pool]`, authority = pool."
            ],
            "type": "pubkey"
          },
          {
            "name": "oracle",
            "type": "pubkey"
          },
          {
            "name": "bump",
            "type": "u8"
          },
          {
            "name": "vaultBump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "swapEvent",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "buyer",
            "type": "pubkey"
          },
          {
            "name": "destination",
            "type": "pubkey"
          },
          {
            "name": "btcOut",
            "type": "u64"
          },
          {
            "name": "lamportsIn",
            "type": "u64"
          },
          {
            "name": "solUsd",
            "type": "u64"
          },
          {
            "name": "btcUsd",
            "type": "u64"
          },
          {
            "name": "expo",
            "type": "i32"
          },
          {
            "name": "ts",
            "type": "i64"
          }
        ]
      }
    }
  ]
};
