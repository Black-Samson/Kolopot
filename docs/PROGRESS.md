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

## 2026-12-03 — Prompt 7: Telegram bot
- `packages/bot`: `/start`, `/help`, `/newcircle`, `/join`, `/pay`, `/status`, plus notifiers (contribution, round complete, payout, reminder). 61 unit tests pass, including handler tests against a fake Telegram API.
- `packages/core/src/chats.ts`: chat ↔ circle mapping, wallet → username, circles for a wallet, chat for a circle.
- Local testing: `pnpm --filter @kolopot/bot dev` (long polling, no deployment) with dev-only `/devattach`. Checked: it starts, registers the command menu, and `/status` for the devnet test circle `G1JTiPLjcm3qCLLwKQVzaakiyaS43MAZGhxNJaGonZvt` renders from real chain + CoinGecko data.
- Links point at `NEXT_PUBLIC_WEB_URL`; the pages don't exist yet (Prompt 8).
- Next step: Prompt 8 (web pages, webhook, Solana Pay).

## 2026-12-03 — Prompt 8: web app, webhook, link / create / join / pay
- API routes: `/api/telegram` (webhook, secret header checked), `/api/link`, `/api/tx/build`, `/api/circles/[circle]`, `/api/circles/confirm`, `/api/tx/confirmed`, `/api/pay/[circle]` (Solana Pay), `/api/faucet`, `/api/rates`.
- Pages (plain styling; design pass is Prompt 10): `/link`, `/create`, `/c/[circle]/join`, `/c/[circle]/pay` (wallet pay, Solana Pay QR, release the pot), minimal `/c/[circle]`.
- Signed `/newcircle` links + on-chain admin check before a circle is attached to a group (closes the Prompt 7 gap).
- Devnet faucet: `faucet:setup` created faucet key `HuqdxmMG…XgQbi` and test mint `4bdrC2K4…kypX` (6 decimals). `/faucet` command and "Get 100 test USDC" button.
- Group notices for new circles and joins; tests check every bot message is valid Telegram HTML.
- Local testing: `pnpm dev:web` + `pnpm dev:tunnel` (cloudflared quick tunnel, webhook set automatically). See `docs/LOCAL-TESTING.md`.
- Checked: core 73 + bot 101 tests pass, `next build` and lint pass, no secret values in the client bundle. On devnet: create and contribute-with-reference transactions built by the server simulate successfully; build routes refuse wrong wallet / tampered link / already paid / round not complete; through the tunnel the pages load and the webhook refuses a wrong secret. Headless Chromium (desktop + iPhone 12 size): link, create, join and pay pages render with no JS errors.
- Not yet done by a human: the full flow with real wallets in Telegram (see the test script). Migration 0002 must be applied first.
- Next step: Prompt 9 (circle dashboard).

## 2026-12-04 — Easier for non-crypto users (before Prompt 9)
- Detached "Devnet test" (`G1JT…Zvt`) from the test group (mapping row only). New dev-only `/devdetach`.
- `/newcircle` alone → **Create a circle** button → guided form: name, amount in ₦ (or USDC) converted live with CoinGecko, members with +/−, weekly/monthly, plain-English summary. Typed shortcut still works.
- `/pay` → **Pay with Phantom** + **Other ways to pay** buttons and a Solana Pay QR image. Pay page on a phone: `solana:` **Pay with Phantom** first, "Open in Phantom" fallback. Server announces Solana Pay payments by itself.
- Fixed: "Back to Telegram" linked to `t.me/@bot` (broken).
- Checked: core 76 + bot 116 tests, typecheck, lint. Headless iPhone 12: form summary for ₦10,000 × 5 weekly at the live rate (₦1,355.11 → 7.38 USDC, pot ≈ 36.90 USDC); pay page shows the right buttons on phone vs desktop, no JS errors. Devnet: a form-mode create transaction simulates OK, bad settings refused with plain messages; a Solana Pay payment (no reference, no page) was found and recorded by the server.
- Not verified yet (needs the iPhone): whether the `solana:` button opens Phantom from Telegram's browser on iOS.

## 2026-12-05 — Prompt 13: deployed to Vercel (ahead of 9–12)
- Live: https://kolopot.vercel.app (Vercel Hobby, Fluid compute, GitHub `main` auto-deploys). Bot webhook → `https://kolopot.vercel.app/api/telegram` with the secret token.
- 17 env vars set in Production (secrets as Sensitive), `CRON_SECRET` generated.
- Local testing now uses a separate dev bot (`TELEGRAM_DEV_BOT_*`); `dev:tunnel` refuses to start without it.
- Checked: Vercel build Ready; `/`, `/link`, `/create` and `/api/rates` return 200 on production (live CoinGecko rate with attribution); `/api/telegram` without the secret returns 401; `set-webhook --info` shows the production URL, 0 pending updates.
- Checked by Odefunso on production with the PC off: full cycle (create, join, both paid, pot released). On iPhone, both "Pay with Phantom" buttons asked to connect first (see DECISIONS.md).
- Next step: Prompt 9 (circle dashboard).

## 2026-12-05 — Prompts 9, 11, 12: dashboard, value card, status picture, reminders
- **Prompt 9:** `/c/[circle]` is a server-rendered public dashboard: status, round, pot in USDC and ₦, turn order with Paid / Waiting / Received / Next, a timeline of on-chain events with Solana Explorer links, and the CoinGecko rate line. Refreshes every 20 s.
- **Prompt 11:** `/c/[circle]/value` (₦ per USDC chart with 3M/1Y/3Y/All, what members paid in valued at each payment day's rate vs today, generated one-liners, P2P only if entered). `/api/og/status/[circle]` PNG status picture. `/card` in the group sends it.
- **Prompt 12:** `GET /api/cron/reminders` (Bearer `CRON_SECRET`), migration `0003_reminders.sql` (applied by Odefunso), `.github/workflows/reminders.yml` every 6 h. Repo secrets `CRON_SECRET` and `REMINDERS_URL` set with `gh`.
- Fixed on the way: RPC batch replies out of order (wrong events on transactions); public devnet refusing batched `getTransaction`. Decoded transactions are now cached per signature in Supabase.
- Checked on production (kolopot.vercel.app): dashboard and value card render at phone size with no JS errors and match `/status` (round 1 of 2, nobody paid); history API numbers match `check-coingecko` exactly; status image returns a PNG; bot command menu now lists `/card`. Workflow run with `test_circle` → `reminded: 1` in "ajo"; normal run → `too_early`; repeat test → `already_reminded_today`. Tests: core 95, bot 119; web typecheck, lint, build pass.
- Not yet checked by a human: the dashboard/value card/`/card` picture on a real phone, and the reminder message in the group.
- Next step: Prompt 10 (design pass). Consider a dedicated devnet RPC (e.g. free Helius) in `SOLANA_RPC_URL`: the public one is slow for history.

## 2026-12-05 — Pay button fix + Helius RPC
- Telegram pay buttons now open our pay page (Phantom's browse link was a dead end in Telegram Desktop). The pay page on a phone without a wallet: Open in Phantom → Open in Solflare → Pay with Solana Pay; on a computer, the extension or the QR.
- `SOLANA_RPC_URL` = Helius devnet (server only, Sensitive on Vercel). `.env` had the Helius URL in `NEXT_PUBLIC_SOLANA_RPC_URL` and a mis-pasted line in `SOLANA_RPC_URL`: swapped back, and production's browser bundles were checked (public URL only, no key).
- Checked on production: pay page as iPhone/Telegram (Phantom, Solflare, Solana Pay, in that order) and as desktop (extension prompt + QR), no JS errors; bot tests 120 pass, including a guard against the browse link.
- Not yet checked by a human: the new button in Telegram Desktop and on iPhone.

## 2026-12-05 — Prompt 10: design pass
- Tokens in `globals.css` (warm trust-green palette, light + system dark mode), Lexend + Source Sans 3 with the latin-ext subset for ₦ (checked in the font files: ₦ is only in latin-ext). See DECISIONS.md.
- Restyled, in order: `/c/[circle]/pay`, `/c/[circle]` (pot card, 4 quick-action tiles, latest 4 events + Show all, value-card link), `/c/[circle]/value`, `/link`, `/create`, `/c/[circle]/join`, a one-screen landing page at `/`, and the `/card` status picture. No logic changes; CoinGecko attribution kept on every page with a ₦ value.
- Checked: typecheck + lint after every page; headless iPhone at 360 px, light and dark, no horizontal scroll, no JS errors, Lexend/Source Sans latin-ext files loaded. All of them then checked on production (kolopot.vercel.app), plus the new `/card` PNG. Note: a burst of ~80 check requests from this machine briefly tripped Vercel's Security Checkpoint (403 bot challenge); it cleared on its own. Space out automated checks.
- Not yet checked by a human: every page on a real iPhone; the connected-wallet states (sticky "Pay 3.68 USDC" bar, paid tick, Take seat, Create) need a wallet, so headless checks only saw the "open in your wallet app" states.
