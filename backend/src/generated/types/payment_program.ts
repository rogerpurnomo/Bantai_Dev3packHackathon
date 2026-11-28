/**
 * Program IDL in camelCase format in order to be used in JS/TS.
 *
 * Note that this is only a type helper and is not the actual IDL. The original
 * IDL can be found at `target/idl/payment_program.json`.
 */
export type PaymentProgram = {
  "address": "EX2bc6YnPEFC17AScyxfWkZoHkNWr2rKCTiCN3o9dY3a",
  "metadata": {
    "name": "paymentProgram",
    "version": "0.1.0",
    "spec": "0.1.0",
    "description": "Bantai payment program: merchants, MYR invoices and atomic SOL -> test-BTC payment"
  },
  "instructions": [
    {
      "name": "cancelInvoice",
      "discriminator": [
        88,
        158,
        54,
        49,
        53,
        26,
        92,
        68
      ],
      "accounts": [
        {
          "name": "owner",
          "signer": true,
          "relations": [
            "merchant"
          ]
        },
        {
          "name": "merchant",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  109,
                  101,
                  114,
                  99,
                  104,
                  97,
                  110,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "merchant.owner",
                "account": "merchant"
              }
            ]
          },
          "relations": [
            "invoice"
          ]
        },
        {
          "name": "invoice",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  105,
                  110,
                  118,
                  111,
                  105,
                  99,
                  101
                ]
              },
              {
                "kind": "account",
                "path": "invoice.merchant",
                "account": "invoice"
              },
              {
                "kind": "account",
                "path": "invoice.reference",
                "account": "invoice"
              }
            ]
          }
        }
      ],
      "args": []
    },
    {
      "name": "createInvoice",
      "discriminator": [
        154,
        170,
        31,
        135,
        134,
        100,
        156,
        146
      ],
      "accounts": [
        {
          "name": "owner",
          "writable": true,
          "signer": true,
          "relations": [
            "merchant"
          ]
        },
        {
          "name": "merchant",
          "docs": [
            "Seeds come from `merchant.owner` so a non-owner signer gets `Unauthorized`",
            "from `has_one`, not a generic seeds error."
          ],
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  109,
                  101,
                  114,
                  99,
                  104,
                  97,
                  110,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "merchant.owner",
                "account": "merchant"
              }
            ]
          }
        },
        {
          "name": "reference"
        },
        {
          "name": "invoice",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  105,
                  110,
                  118,
                  111,
                  105,
                  99,
                  101
                ]
              },
              {
                "kind": "account",
                "path": "merchant"
              },
              {
                "kind": "account",
                "path": "reference"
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
          "name": "myrSen",
          "type": "u64"
        },
        {
          "name": "usdCents",
          "type": "u64"
        },
        {
          "name": "btcAmount",
          "type": "u64"
        }
      ]
    },
    {
      "name": "payInvoice",
      "discriminator": [
        104,
        6,
        62,
        239,
        197,
        206,
        208,
        220
      ],
      "accounts": [
        {
          "name": "buyer",
          "docs": [
            "Fee payer and SOL source."
          ],
          "writable": true,
          "signer": true
        },
        {
          "name": "invoice",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  105,
                  110,
                  118,
                  111,
                  105,
                  99,
                  101
                ]
              },
              {
                "kind": "account",
                "path": "invoice.merchant",
                "account": "invoice"
              },
              {
                "kind": "account",
                "path": "invoice.reference",
                "account": "invoice"
              }
            ]
          }
        },
        {
          "name": "merchant"
        },
        {
          "name": "merchantBtcAta",
          "writable": true
        },
        {
          "name": "btcMint"
        },
        {
          "name": "reference"
        },
        {
          "name": "oracle"
        },
        {
          "name": "pool",
          "writable": true
        },
        {
          "name": "btcVault",
          "writable": true
        },
        {
          "name": "mockSwapProgram",
          "address": "5mmeGwSoSPbFJQ4Rx97mteuMskYoEzzXN4gYj3vp7F8H"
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
          "name": "maxLamportsIn",
          "type": "u64"
        }
      ]
    },
    {
      "name": "registerMerchant",
      "discriminator": [
        238,
        245,
        77,
        132,
        161,
        88,
        216,
        248
      ],
      "accounts": [
        {
          "name": "owner",
          "writable": true,
          "signer": true
        },
        {
          "name": "merchant",
          "docs": [
            "`init` makes a second registration for the same owner fail (\"already in use\")."
          ],
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  109,
                  101,
                  114,
                  99,
                  104,
                  97,
                  110,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "owner"
              }
            ]
          }
        },
        {
          "name": "payoutMint"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "defaultSlippageBps",
          "type": "u16"
        }
      ]
    }
  ],
  "accounts": [
    {
      "name": "invoice",
      "discriminator": [
        51,
        194,
        250,
        114,
        6,
        104,
        18,
        164
      ]
    },
    {
      "name": "merchant",
      "discriminator": [
        71,
        235,
        30,
        40,
        231,
        21,
        32,
        64
      ]
    }
  ],
  "events": [
    {
      "name": "invoiceCreated",
      "discriminator": [
        189,
        114,
        235,
        219,
        193,
        125,
        47,
        54
      ]
    },
    {
      "name": "paymentEvent",
      "discriminator": [
        132,
        136,
        157,
        119,
        91,
        254,
        225,
        20
      ]
    }
  ],
  "errors": [
    {
      "code": 6000,
      "name": "unauthorized",
      "msg": "Signer is not the merchant owner"
    },
    {
      "code": 6001,
      "name": "invalidSlippage",
      "msg": "Slippage must be at most 1000 bps"
    },
    {
      "code": 6002,
      "name": "invalidAmount",
      "msg": "Amount must be greater than zero"
    },
    {
      "code": 6003,
      "name": "invalidMint",
      "msg": "Mint must be the merchant's 8-decimal payout mint"
    },
    {
      "code": 6004,
      "name": "invalidMerchant",
      "msg": "Merchant account does not match the invoice"
    },
    {
      "code": 6005,
      "name": "invalidMerchantAta",
      "msg": "Destination is not the merchant's associated token account"
    },
    {
      "code": 6006,
      "name": "invalidReference",
      "msg": "Reference does not match the invoice"
    },
    {
      "code": 6007,
      "name": "invoiceNotPending",
      "msg": "Invoice is not pending"
    },
    {
      "code": 6008,
      "name": "invoiceExpired",
      "msg": "Invoice has expired"
    },
    {
      "code": 6009,
      "name": "insufficientOutput",
      "msg": "Merchant received less than the slippage floor"
    },
    {
      "code": 6010,
      "name": "mathOverflow",
      "msg": "Arithmetic overflow"
    }
  ],
  "types": [
    {
      "name": "invoice",
      "docs": [
        "PDA `[b\"invoice\", merchant, reference]`."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "merchant",
            "docs": [
              "MUST stay the first field: the backend filters with memcmp at offset 8."
            ],
            "type": "pubkey"
          },
          {
            "name": "reference",
            "type": "pubkey"
          },
          {
            "name": "myrSen",
            "docs": [
              "MYR x 100."
            ],
            "type": "u64"
          },
          {
            "name": "usdCents",
            "docs": [
              "USD x 100."
            ],
            "type": "u64"
          },
          {
            "name": "btcAmount",
            "docs": [
              "Test-BTC base units (8 decimals)."
            ],
            "type": "u64"
          },
          {
            "name": "slippageBps",
            "type": "u16"
          },
          {
            "name": "createdAt",
            "type": "i64"
          },
          {
            "name": "expiresAt",
            "type": "i64"
          },
          {
            "name": "status",
            "type": {
              "defined": {
                "name": "invoiceStatus"
              }
            }
          },
          {
            "name": "bump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "invoiceCreated",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "invoice",
            "type": "pubkey"
          },
          {
            "name": "merchant",
            "type": "pubkey"
          },
          {
            "name": "reference",
            "type": "pubkey"
          },
          {
            "name": "myrSen",
            "type": "u64"
          },
          {
            "name": "btcAmount",
            "type": "u64"
          },
          {
            "name": "expiresAt",
            "type": "i64"
          }
        ]
      }
    },
    {
      "name": "invoiceStatus",
      "docs": [
        "\"Expired\" is derived off-chain from `expires_at`."
      ],
      "type": {
        "kind": "enum",
        "variants": [
          {
            "name": "pending"
          },
          {
            "name": "paid"
          },
          {
            "name": "cancelled"
          }
        ]
      }
    },
    {
      "name": "merchant",
      "docs": [
        "PDA `[b\"merchant\", owner]`."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "owner",
            "type": "pubkey"
          },
          {
            "name": "payoutMint",
            "docs": [
              "Test BTC mint."
            ],
            "type": "pubkey"
          },
          {
            "name": "defaultSlippageBps",
            "type": "u16"
          },
          {
            "name": "bump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "paymentEvent",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "invoice",
            "type": "pubkey"
          },
          {
            "name": "merchant",
            "type": "pubkey"
          },
          {
            "name": "buyer",
            "type": "pubkey"
          },
          {
            "name": "reference",
            "type": "pubkey"
          },
          {
            "name": "myrSen",
            "type": "u64"
          },
          {
            "name": "usdCents",
            "type": "u64"
          },
          {
            "name": "btcAmount",
            "type": "u64"
          },
          {
            "name": "lamportsPaid",
            "type": "u64"
          },
          {
            "name": "paidAt",
            "type": "i64"
          }
        ]
      }
    }
  ]
};
