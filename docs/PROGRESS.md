# Progress log

Claude Code appends to this file at the end of each session (see "End-of-session prompt" in PROMPTS.md).

## 2026-12-02
- Repo created: CLAUDE.md, prompt pack, setup guide, decisions log, submission checklist.
- Next step: run Prompt 0 (environment check) in Claude Code inside WSL.

## 2026-12-03 — Prompts 0–6 done
- **Prompt 0, toolchain:** WSL2 Ubuntu with Solana CLI 4.1.2, Anchor 1.2.2 (avm), Node 22, pnpm 10.28. Solana CLI points at devnet with a funded keypair.
- **Prompt 1, scaffold:** Anchor workspace at the repo root, pnpm workspace, `@kolopot/core` and `@kolopot/bot` packages, shared strict `tsconfig.base.json`. `apps/web` (Next.js 16 + shadcn/ui) already existed and wasn't touched.
- **Prompt 2, program:** `create_circle`, `join_circle`, `contribute`, permissionless `payout` and `close_circle`, with custom errors and events. Later change: `close_circle` also closes Open circles and sends stray vault tokens to the admin (see DECISIONS.md).
- **Prompt 3, program tests:** 24 Anchor tests pass on a local validator (`pnpm anchor-test`): a full 3-member rotation with exact balances, plus failure cases for join, contribute, payout and close. Program deployed to devnet as `GZdgwNqrftaedYB3rNPXnXU2ivHoTrR874Fpw5aN7bKz`.
- **Prompt 4, core package:** `getCircle` (a display-ready view read from the chain), unsigned transaction builders (create, join, contribute, payout), USDC and ₦ formatting. `devnet:setup` created a real 3-member test circle on devnet with a **test USDC mint** (6 decimals, minted by the admin wallet), left in round 2 with one member unpaid. `smoke` reads it back.
- **Prompt 5, CoinGecko rates:** one fetch wrapper (Pro key header, retries, ≤ 250 requests/min), live USDC/SOL → NGN/USD rates (60 s cache), USDC/NGN history (24 h cache), manual P2P rates only. Checked with the Pro key: 365 days runs ₦1,447.22 → ₦1,355.52 (the naira strengthened about 6.3%).
- **Prompt 6, Supabase and wallet linking:** migration `0001_init.sql` creates 5 tables with RLS on and no policies, applied in the dashboard. `check-supabase` confirms it. Wallet linking uses single-use 10-minute nonces and ed25519 signature checks.
- Core unit tests (vitest) pass: format, config, circles, CoinGecko client, cache, rates, linking.
- Next step: Prompt 7 (Telegram bot), plus a local long-polling dev mode for testing in a real group.
