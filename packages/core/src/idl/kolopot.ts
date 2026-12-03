/**
 * Program IDL in camelCase format in order to be used in JS/TS.
 *
 * Note that this is only a type helper and is not the actual IDL. The original
 * IDL can be found at `target/idl/kolopot.json`.
 */
export type Kolopot = {
  "address": "GZdgwNqrftaedYB3rNPXnXU2ivHoTrR874Fpw5aN7bKz",
  "metadata": {
    "name": "kolopot",
    "version": "0.1.0",
    "spec": "0.1.0",
    "description": "Created with Anchor"
  },
  "instructions": [
    {
      "name": "closeCircle",
      "discriminator": [
        249,
        63,
        161,
        46,
        147,
        239,
        34,
        37
      ],
      "accounts": [
        {
          "name": "admin",
          "writable": true,
          "signer": true,
          "relations": [
            "circle"
          ]
        },
        {
          "name": "circle",
          "docs": [
            "`close = admin` returns the circle account's rent to the admin."
          ],
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  105,
                  114,
                  99,
                  108,
                  101
                ]
              },
              {
                "kind": "account",
                "path": "circle.admin",
                "account": "circle"
              },
              {
                "kind": "account",
                "path": "circle.circleId",
                "account": "circle"
              }
            ]
          }
        },
        {
          "name": "mint",
          "relations": [
            "circle"
          ]
        },
        {
          "name": "vault",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "account",
                "path": "circle"
              },
              {
                "kind": "account",
                "path": "tokenProgram"
              },
              {
                "kind": "account",
                "path": "mint"
              }
            ],
            "program": {
              "kind": "const",
              "value": [
                140,
                151,
                37,
                143,
                78,
                36,
                137,
                241,
                187,
                61,
                16,
                41,
                20,
                142,
                13,
                131,
                11,
                90,
                19,
                153,
                218,
                255,
                16,
                132,
                4,
                142,
                123,
                216,
                219,
                233,
                248,
                89
              ]
            }
          }
        },
        {
          "name": "adminTokenAccount",
          "docs": [
            "Receives any tokens left in the vault. Must already exist; the client can",
            "prepend an idempotent \"create associated token account\" instruction."
          ],
          "writable": true
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        }
      ],
      "args": []
    },
    {
      "name": "contribute",
      "discriminator": [
        82,
        33,
        68,
        131,
        32,
        0,
        205,
        95
      ],
      "accounts": [
        {
          "name": "member",
          "signer": true
        },
        {
          "name": "circle",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  105,
                  114,
                  99,
                  108,
                  101
                ]
              },
              {
                "kind": "account",
                "path": "circle.admin",
                "account": "circle"
              },
              {
                "kind": "account",
                "path": "circle.circleId",
                "account": "circle"
              }
            ]
          }
        },
        {
          "name": "mint",
          "relations": [
            "circle"
          ]
        },
        {
          "name": "memberTokenAccount",
          "docs": [
            "The member's own token account the contribution comes from."
          ],
          "writable": true
        },
        {
          "name": "vault",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "account",
                "path": "circle"
              },
              {
                "kind": "account",
                "path": "tokenProgram"
              },
              {
                "kind": "account",
                "path": "mint"
              }
            ],
            "program": {
              "kind": "const",
              "value": [
                140,
                151,
                37,
                143,
                78,
                36,
                137,
                241,
                187,
                61,
                16,
                41,
                20,
                142,
                13,
                131,
                11,
                90,
                19,
                153,
                218,
                255,
                16,
                132,
                4,
                142,
                123,
                216,
                219,
                233,
                248,
                89
              ]
            }
          }
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        }
      ],
      "args": []
    },
    {
      "name": "createCircle",
      "discriminator": [
        186,
        99,
        49,
        131,
        31,
        51,
        13,
        198
      ],
      "accounts": [
        {
          "name": "admin",
          "writable": true,
          "signer": true
        },
        {
          "name": "circle",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  105,
                  114,
                  99,
                  108,
                  101
                ]
              },
              {
                "kind": "account",
                "path": "admin"
              },
              {
                "kind": "arg",
                "path": "circleId"
              }
            ]
          }
        },
        {
          "name": "mint",
          "docs": [
            "Contribution token (USDC in the app)."
          ]
        },
        {
          "name": "vault",
          "docs": [
            "The pot: the circle PDA's associated token account for `mint`.",
            "Only the program (signing as the circle PDA) can move funds out of it."
          ],
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "account",
                "path": "circle"
              },
              {
                "kind": "account",
                "path": "tokenProgram"
              },
              {
                "kind": "account",
                "path": "mint"
              }
            ],
            "program": {
              "kind": "const",
              "value": [
                140,
                151,
                37,
                143,
                78,
                36,
                137,
                241,
                187,
                61,
                16,
                41,
                20,
                142,
                13,
                131,
                11,
                90,
                19,
                153,
                218,
                255,
                16,
                132,
                4,
                142,
                123,
                216,
                219,
                233,
                248,
                89
              ]
            }
          }
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        },
        {
          "name": "associatedTokenProgram",
          "address": "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "circleId",
          "type": "u64"
        },
        {
          "name": "contributionAmount",
          "type": "u64"
        },
        {
          "name": "maxMembers",
          "type": "u8"
        },
        {
          "name": "periodSeconds",
          "type": "i64"
        }
      ]
    },
    {
      "name": "joinCircle",
      "discriminator": [
        231,
        168,
        235,
        18,
        99,
        12,
        22,
        7
      ],
      "accounts": [
        {
          "name": "member",
          "signer": true
        },
        {
          "name": "circle",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  105,
                  114,
                  99,
                  108,
                  101
                ]
              },
              {
                "kind": "account",
                "path": "circle.admin",
                "account": "circle"
              },
              {
                "kind": "account",
                "path": "circle.circleId",
                "account": "circle"
              }
            ]
          }
        }
      ],
      "args": []
    },
    {
      "name": "payout",
      "discriminator": [
        149,
        140,
        194,
        236,
        174,
        189,
        6,
        239
      ],
      "accounts": [
        {
          "name": "circle",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  105,
                  114,
                  99,
                  108,
                  101
                ]
              },
              {
                "kind": "account",
                "path": "circle.admin",
                "account": "circle"
              },
              {
                "kind": "account",
                "path": "circle.circleId",
                "account": "circle"
              }
            ]
          }
        },
        {
          "name": "mint",
          "relations": [
            "circle"
          ]
        },
        {
          "name": "vault",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "account",
                "path": "circle"
              },
              {
                "kind": "account",
                "path": "tokenProgram"
              },
              {
                "kind": "account",
                "path": "mint"
              }
            ],
            "program": {
              "kind": "const",
              "value": [
                140,
                151,
                37,
                143,
                78,
                36,
                137,
                241,
                187,
                61,
                16,
                41,
                20,
                142,
                13,
                131,
                11,
                90,
                19,
                153,
                218,
                255,
                16,
                132,
                4,
                142,
                123,
                216,
                219,
                233,
                248,
                89
              ]
            }
          }
        },
        {
          "name": "recipientTokenAccount",
          "docs": [
            "Must be a token account of `mint` owned by `members[current_round]`",
            "(checked in the handler so the error is `WrongRecipient`)."
          ],
          "writable": true
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        }
      ],
      "args": []
    }
  ],
  "accounts": [
    {
      "name": "circle",
      "discriminator": [
        27,
        59,
        8,
        117,
        62,
        199,
        222,
        252
      ]
    }
  ],
  "events": [
    {
      "name": "circleClosed",
      "discriminator": [
        205,
        90,
        185,
        247,
        113,
        234,
        159,
        176
      ]
    },
    {
      "name": "circleCompleted",
      "discriminator": [
        188,
        139,
        54,
        215,
        94,
        34,
        139,
        54
      ]
    },
    {
      "name": "circleCreated",
      "discriminator": [
        210,
        110,
        215,
        179,
        247,
        145,
        243,
        135
      ]
    },
    {
      "name": "contributed",
      "discriminator": [
        196,
        199,
        157,
        136,
        180,
        222,
        100,
        118
      ]
    },
    {
      "name": "memberJoined",
      "discriminator": [
        156,
        199,
        149,
        88,
        193,
        203,
        191,
        210
      ]
    },
    {
      "name": "paidOut",
      "discriminator": [
        6,
        137,
        209,
        225,
        252,
        53,
        249,
        252
      ]
    }
  ],
  "errors": [
    {
      "code": 6000,
      "name": "circleNotOpen",
      "msg": "This circle is not open for new members"
    },
    {
      "code": 6001,
      "name": "circleNotActive",
      "msg": "This circle is not active"
    },
    {
      "code": 6002,
      "name": "circleFull",
      "msg": "This circle is already full"
    },
    {
      "code": 6003,
      "name": "alreadyMember",
      "msg": "This wallet is already a member of the circle"
    },
    {
      "code": 6004,
      "name": "notMember",
      "msg": "This wallet is not a member of the circle"
    },
    {
      "code": 6005,
      "name": "alreadyPaidThisRound",
      "msg": "This member has already paid for the current round"
    },
    {
      "code": 6006,
      "name": "roundNotComplete",
      "msg": "Not every member has paid for the current round yet"
    },
    {
      "code": 6007,
      "name": "circleNotClosable",
      "msg": "A circle can only be closed before it starts or after every round is paid out"
    },
    {
      "code": 6008,
      "name": "invalidMemberCount",
      "msg": "A circle must have between 2 and 20 members"
    },
    {
      "code": 6009,
      "name": "invalidAmount",
      "msg": "Contribution amount must be greater than zero and the pot must fit in a u64"
    },
    {
      "code": 6010,
      "name": "invalidPeriod",
      "msg": "Round period must be greater than zero seconds"
    },
    {
      "code": 6011,
      "name": "wrongRecipient",
      "msg": "The payout account does not belong to this round's recipient"
    },
    {
      "code": 6012,
      "name": "mathOverflow",
      "msg": "Arithmetic overflow"
    }
  ],
  "types": [
    {
      "name": "circle",
      "docs": [
        "One rotating savings circle. PDA seeds: [\"circle\", admin, circle_id (u64 LE)]."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "admin",
            "type": "pubkey"
          },
          {
            "name": "circleId",
            "type": "u64"
          },
          {
            "name": "mint",
            "docs": [
              "Token mint for contributions (USDC in the app)."
            ],
            "type": "pubkey"
          },
          {
            "name": "contributionAmount",
            "docs": [
              "Amount each member pays per round, in mint base units (USDC: 6 decimals)."
            ],
            "type": "u64"
          },
          {
            "name": "maxMembers",
            "type": "u8"
          },
          {
            "name": "members",
            "docs": [
              "Payout order = join order."
            ],
            "type": {
              "vec": "pubkey"
            }
          },
          {
            "name": "periodSeconds",
            "type": "i64"
          },
          {
            "name": "roundStartTs",
            "type": "i64"
          },
          {
            "name": "currentRound",
            "type": "u8"
          },
          {
            "name": "paidMask",
            "docs": [
              "Bit i set = members[i] has paid in the current round."
            ],
            "type": "u32"
          },
          {
            "name": "status",
            "type": {
              "defined": {
                "name": "circleStatus"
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
      "name": "circleClosed",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "circle",
            "type": "pubkey"
          },
          {
            "name": "sweptAmount",
            "docs": [
              "Stray tokens sent from the vault to the admin before closing (usually 0)."
            ],
            "type": "u64"
          }
        ]
      }
    },
    {
      "name": "circleCompleted",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "circle",
            "type": "pubkey"
          }
        ]
      }
    },
    {
      "name": "circleCreated",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "circle",
            "type": "pubkey"
          },
          {
            "name": "admin",
            "type": "pubkey"
          },
          {
            "name": "circleId",
            "type": "u64"
          },
          {
            "name": "mint",
            "type": "pubkey"
          },
          {
            "name": "contributionAmount",
            "type": "u64"
          },
          {
            "name": "maxMembers",
            "type": "u8"
          },
          {
            "name": "periodSeconds",
            "type": "i64"
          }
        ]
      }
    },
    {
      "name": "circleStatus",
      "type": {
        "kind": "enum",
        "variants": [
          {
            "name": "open"
          },
          {
            "name": "active"
          },
          {
            "name": "completed"
          }
        ]
      }
    },
    {
      "name": "contributed",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "circle",
            "type": "pubkey"
          },
          {
            "name": "member",
            "type": "pubkey"
          },
          {
            "name": "round",
            "type": "u8"
          },
          {
            "name": "amount",
            "type": "u64"
          },
          {
            "name": "paidMask",
            "type": "u32"
          }
        ]
      }
    },
    {
      "name": "memberJoined",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "circle",
            "type": "pubkey"
          },
          {
            "name": "member",
            "type": "pubkey"
          },
          {
            "name": "slot",
            "docs": [
              "Position in the payout order (0-based)."
            ],
            "type": "u8"
          },
          {
            "name": "circleStarted",
            "docs": [
              "True if this join filled the circle and started round 0."
            ],
            "type": "bool"
          }
        ]
      }
    },
    {
      "name": "paidOut",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "circle",
            "type": "pubkey"
          },
          {
            "name": "recipient",
            "type": "pubkey"
          },
          {
            "name": "round",
            "type": "u8"
          },
          {
            "name": "amount",
            "type": "u64"
          }
        ]
      }
    }
  ],
  "constants": [
    {
      "name": "circleSeed",
      "docs": [
        "Seed prefix for the Circle PDA: [\"circle\", admin, circle_id (u64 LE)]."
      ],
      "type": "bytes",
      "value": "[99, 105, 114, 99, 108, 101]"
    },
    {
      "name": "maxMembers",
      "docs": [
        "Largest allowed circle. Also bounds `paid_mask` (u32) and the account size."
      ],
      "type": "u8",
      "value": "20"
    },
    {
      "name": "minMembers",
      "docs": [
        "Smallest allowed circle (a \"circle\" of one is just a deposit)."
      ],
      "type": "u8",
      "value": "2"
    }
  ]
};
