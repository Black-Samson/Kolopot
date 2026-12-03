# @kolopot/core
Chat-agnostic, server-only logic: circle reads, transaction builders, CoinGecko rates, wallet linking. No Telegram imports.

| Module | What it does |
|---|---|
| `config.ts` | Zod-validated env (RPC, program ID, USDC mint, CoinGecko, Supabase). Placeholder values from `.env.example` count as unset. |
| `circles.ts` | `getCircle` (display-ready view read from the chain), `findCirclePda`, `buildCreateCircleTx` / `buildJoinTx` / `buildContributeTx` / `buildPayoutTx` (unsigned, user pays the fee, USDC account created if missing). |
| `format.ts` | USDC base units ↔ display (2 decimals), ₦ formatting (`en-NG`), "rate as of …" in Lagos time. |

The program IDL lives in `src/idl/` (copied from `target/`, which isn't committed). After changing the program: `anchor build && pnpm --filter @kolopot/core sync-idl`.

## Commands
Scripts read the repo-root `.env`.
```bash
pnpm --filter @kolopot/core test        # unit tests (vitest)
pnpm --filter @kolopot/core typecheck
pnpm --filter @kolopot/core devnet:setup        # create a real 3-member test circle on devnet
pnpm --filter @kolopot/core smoke <circle>      # print getCircle output for any circle
```

`devnet:setup` uses your Solana CLI wallet (`~/.config/solana/id.json`, or `SOLANA_KEYPAIR=<path>`) as admin, spends about 0.17 devnet SOL, generates 3 member wallets in `keypairs/` (gitignored) and uses a **test USDC mint** it creates (real devnet USDC only comes from Circle's web faucet). It leaves the circle in round 2 with one member unpaid, so the smoke output shows who it's waiting on.
