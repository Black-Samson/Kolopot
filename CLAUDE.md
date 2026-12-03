# CLAUDE.md — Kolopot project context

Read this file fully before doing any work in this repo. It is the source of truth for decisions already made. If a prompt conflicts with this file, ask before deviating.

## What Kolopot is

Kolopot is an Ajo / Esusu (rotating savings circle) on Solana, run from a Telegram group chat.

- A group admin creates a circle in the chat. Members link a Solana wallet and take a slot.
- Each round, every member contributes a fixed amount of USDC into a vault controlled by a Solana program (not by a person).
- When everyone has paid, the full pot is paid out to that round's member, in join order. Then the next round starts.
- Every amount is also shown in Naira (₦) using CoinGecko rates, with the rate's source and time.

**Core promise: trust.** No collector can run off with the pot, and every payment is visible on-chain.
**Secondary feature: honest money context.** A value card that shows the real ₦/USDC history, never a cherry-picked one.

## Hackathon context (hard constraints)

- Event: "Long Tail" — CoinGecko API × Superteam Earn, Solana. Track: **Consumer Apps**.
- Build window 1–15 Dec 2026. **Submissions close 15 Dec 2026, 23:59 UTC.** Results 22 Dec.
- All code must be written from 1 Dec 2026 onward.
- CoinGecko API must be **core** to the product (it is judged). Solana must be used meaningfully.
- **Never commit secrets.** A leaked API key disqualifies the entry. Only `.env.example` with placeholder values is committed.
- **Never fabricate data or results.** Fabricated results disqualify the entry. If data is unavailable, show that it is unavailable.
- Every place CoinGecko data appears must carry attribution ("Data provided by CoinGecko", linking to coingecko.com), per the CoinGecko attribution guide.
- Judging: usefulness, CoinGecko data at work, execution (a judge can run it from the README), Solana integration, design + 3-minute demo.

## Architecture

pnpm monorepo. Anchor workspace at the repo root.

```
kolopot/
├── Anchor.toml               # Anchor workspace (created by `anchor init` in Prompt 1)
├── programs/kolopot/         # Anchor program (Rust)
├── tests/                    # Anchor TS tests
├── packages/core/            # Chat-agnostic logic: circles, rates, linking, tx builders
├── packages/bot/             # Telegram adapter (grammY). Only talks to core.
├── apps/web/                 # Next.js app (exists): pages + API routes (bot webhook, Solana Pay, cron)
├── supabase/                 # SQL migrations
└── docs/                     # PROMPTS.md, ARCHITECTURE.md, DECISIONS.md, checklist
```

Rules:
1. **The chain is the source of truth for money.** Who paid, pot size, round number and payout order are always read from the program accounts. Supabase only stores mappings (Telegram ↔ wallet, chat ↔ circle), nonces and caches.
2. **`packages/core` must not import anything Telegram-specific.** A WhatsApp adapter must be able to plug in later by only writing a new package.
3. The bot runs as a **webhook** inside the Next.js app on Vercel (`apps/web/app/api/telegram/route.ts`), not a long-running process.
4. Mobile-first web UI. Every link is opened from Telegram on a phone.

## Tech stack (decided)

- Solana: Anchor 1.2.2 + Solana CLI 4.1.2 (pinned in Anchor.toml `[toolchain]`), **devnet only**.
- TS Solana client: `@anchor-lang/core` (Anchor 1.x's client, successor to `@coral-xyz/anchor`) + `@solana/web3.js` 1.x + `@solana/spl-token` (for compatibility with the Anchor client).
- Web: Next.js 16 (App Router) + TypeScript + Tailwind v4, `@solana/wallet-adapter-react` (Phantom, Solflare), `@solana/pay`. **`apps/web` already exists** (package `@kolopot/web`, `src/` dir, alias `@/*`). Next 16 has breaking changes: read `apps/web/AGENTS.md` and the docs in `node_modules/next/dist/docs/` before writing Next code.
- UI (installed; tool explanations live in Odefunso's separate `hackathon-ui-starter` repo, UI-GUIDE.md): shadcn/ui (Radix base, components in `apps/web/src/components/ui/`), Lucide icons, Sonner toasts (`<Toaster />` already in the root layout), Recharts for the value chart, Motion for 1–2 key moments only (paid tick, payout celebration). **No other UI libraries without asking.** Colours only via the tokens in `apps/web/src/app/globals.css`, never hex codes in components. Every transaction uses `toast.promise`. Add shadcn components with `pnpm dlx shadcn@latest add <name>` from `apps/web`.
- Bot: grammY (TypeScript), webhook mode.
- Database: Supabase (Postgres). Service role key is server-side only.
- Hosting: Vercel (free plan). Free cron runs once a day only; use GitHub Actions schedule for more frequent reminders.
- Dev environment: **WSL2 Ubuntu** on Windows. All Solana/Anchor commands run inside WSL.

## Solana program design (v1)

Circle account — PDA seeds `["circle", admin, circle_id (u64 LE)]`:
- `admin: Pubkey`, `circle_id: u64`, `mint: Pubkey` (USDC)
- `contribution_amount: u64` (in mint base units, USDC = 6 decimals)
- `max_members: u8` (2..=20), `members: Vec<Pubkey>` (payout order = join order)
- `period_seconds: i64`, `round_start_ts: i64`
- `current_round: u8`, `paid_mask: u32` (bit i = member i paid this round)
- `status: CircleStatus { Open, Active, Completed }`, `bump: u8`

Vault: the associated token account for `mint` owned by the circle PDA.

Instructions:
| Instruction | Who | Rules |
|---|---|---|
| `create_circle` | admin | sets params, creates vault, status Open, admin does NOT auto-join |
| `join_circle` | any wallet | status Open, not already a member, not full. When full → status Active, `round_start_ts = now` |
| `contribute` | member | status Active, not already paid this round, transfers exactly `contribution_amount` into vault, sets bit |
| `payout` | anyone (permissionless crank) | status Active, all bits set. Transfers `contribution_amount * members.len()` to `members[current_round]`'s token account. Clears mask, `current_round += 1`, `round_start_ts = now`. If `current_round == members.len()` → Completed |
| `close_circle` | admin | status Completed, vault empty. Closes vault and circle, rent to admin |

Out of scope for v1: penalties, collateral, voting, custom payout order, non-USDC contributions on-chain. A missed payment simply blocks the round, and the bot/UI says who it is waiting on.

Emit Anchor events for: CircleCreated, MemberJoined, Contributed, PaidOut, CircleCompleted.

## CoinGecko facts (verified — do not "fix" these)

- The Analyst key is a **Pro** key. Base URL `https://pro-api.coingecko.com/api/v3`, header `x-cg-pro-api-key`. (Demo keys use `api.coingecko.com` + `x-cg-demo-api-key` — not ours.) Make base URL + header configurable via env so the public endpoint can be used as a fallback in dev.
- Plan limits: 500k calls, 500 requests/min, key valid until 31 Dec 2026. Cache aggressively.
- Live rates: `GET /simple/price?ids=usd-coin,solana&vs_currencies=ngn,usd&include_last_updated_at=true`
- History: `GET /coins/usd-coin/market_chart?vs_currency=ngn&days=365&interval=daily`, or `/market_chart/range?vs_currency=ngn&from=<unix>&to=<unix>` for longer windows.
- Verified 2 Dec 2026 (public endpoint): 1 USDC = ₦1,447.92 on 3 Dec 2025 and ≈ ₦1,357.10 on 2 Dec 2026. **The naira strengthened ~6.3% over that 12-month window.** Do not design any copy that claims "USDC beat the naira" for that window. Show the real curve and let the user pick the window.
- CoinGecko's NGN rate is the **official-side** rate. A P2P (street) rate is different (≈ +5% on 2 Dec 2026). There is **no verified free P2P API**. Binance delisted all NGN P2P pairs on 28 Feb 2024 — do not use Binance. P2P values can only be entered manually, each stored with `source` and `observed_at`, and always displayed with that label. If none exists, show nothing for P2P.

## Telegram decision

Telegram ships first because WhatsApp's official Groups API caps groups at 8 participants, only works for groups created via the API, and requires an Official Business Account. The WhatsApp path (later) is DM-based plus a shareable status image the admin pastes into the group. Keep this reasoning in README "Why Telegram first".

## Coding conventions

- TypeScript strict mode everywhere. Zod for validating env vars and API inputs.
- Amounts: always integers in base units (`bigint` / `BN`) until display. Never floats for money.
- Display: USDC with 2 decimals; ₦ formatted with `Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN' })`; always show "rate as of <time>".
- Errors: user-facing messages in plain English, no jargon. Log details server-side.
- No secret ever reaches the browser bundle. Only `NEXT_PUBLIC_*` vars are public, and none of those may be keys.

## Git workflow (important)

- Many **small** commits using Conventional Commits: `feat(program): add join_circle`, `test(program): cover full 3-member rotation`, `fix(bot): ...`, `docs(readme): ...`, `chore: ...`.
- Commit after each working step, not at the end of a big task. Never bundle unrelated changes.
- Never commit `.env`, keypairs (`*.json` wallets, `id.json`), or `target/`.
- Before every commit, check `git diff --cached` for anything that looks like a key.

## Definition of done for any task

1. It builds and its tests pass.
2. You ran it (or the relevant test) and saw it work — say what you ran.
3. README/docs updated if behavior or setup changed.
4. Committed in small conventional commits.
