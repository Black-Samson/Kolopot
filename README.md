# Kolopot

**Ajo / Esusu savings circles on Solana, run from your group chat.**
Everyone pays into a pot that no single person controls. Each round, the full pot goes to the next member automatically. Every amount is shown in USDC and Naira.

> Built for **Long Tail** — CoinGecko API × Superteam hackathon on Solana (Consumer Apps track). All code written from 1 Dec 2026 onward.

🚧 Work in progress. This README is filled in as the build progresses (see `docs/PROMPTS.md`, Prompt 15).

## Live links
- Web app: https://kolopot.vercel.app (devnet)
- Telegram bot: [@Kolopot_bot](https://t.me/Kolopot_bot)
- Program ID (devnet): [`GZdgwNqrftaedYB3rNPXnXU2ivHoTrR874Fpw5aN7bKz`](https://explorer.solana.com/address/GZdgwNqrftaedYB3rNPXnXU2ivHoTrR874Fpw5aN7bKz?cluster=devnet)
- Demo video (≤ 3 min): _TBD_

## The problem
Ajo/Esusu circles help millions of people save, but they run on trust in one collector. When the collector disappears, the pot goes with them.

## How it works
_TBD — flow + architecture diagram._

## How CoinGecko API is used
_TBD — endpoint → what it powers → caching._

## How Solana is used
_TBD — program instructions, vault PDA, Solana Pay, wallets._

## Why Telegram first
WhatsApp's official Groups API caps groups at 8 participants, only works with groups created through the API, and requires an Official Business Account. Ajo groups are bigger than that, so Kolopot ships on Telegram first. The chat logic lives in a separate adapter, so a WhatsApp adapter (DM-based, plus a shareable status image for the group) can plug in later.

## Honest data
Naira rates come from CoinGecko (official-side rate). P2P rates are only shown when entered manually, always labelled with their source and time. We show the real ₦/USDC curve for any window — including periods where the naira strengthened.

## Setup
See `docs/SETUP.md` (full steps added as the build progresses).

### Program tests
Inside WSL, with the Solana CLI on your `PATH`:
```bash
pnpm install
pnpm anchor-test   # builds the program and runs tests/ on a local validator
```

### Run the whole app locally (website + bot, from your phone too)
Two terminal tabs (full steps, one-time setup and a test script: `docs/LOCAL-TESTING.md`):
```bash
pnpm dev:web      # tab 1: Next.js on http://localhost:3000 (the bot runs inside it as a webhook)
pnpm dev:tunnel   # tab 2: free Cloudflare quick tunnel + points the Telegram webhook at it
```
Devnet test tokens: `pnpm --filter @kolopot/core faucet:setup` once, then the
**Get 100 test USDC** button or `/faucet` (devnet only, once per wallet per 24 h).
Bot commands and details: `packages/bot/README.md`.

Local testing uses a **separate dev bot** (`TELEGRAM_DEV_BOT_TOKEN` in `.env`), so it never
takes over the deployed bot. `dev:tunnel` refuses to start without one.

### Deploy (Vercel, free plan)
The web app and the bot (a webhook inside it) run on Vercel. Every push to `main` redeploys.
- Vercel project settings: **Root Directory `apps/web`**, framework Next.js, Node 22.x,
  "Include files outside the root directory" on (the app imports `packages/core` and `packages/bot`).
  Vercel finds `pnpm-lock.yaml` at the repo root and installs the whole workspace.
- Fluid compute is on (`apps/web/vercel.json`): the Solana Pay watcher needs a function to stay
  up to ~4 minutes after answering a wallet (see `docs/DECISIONS.md`).
- Environment variables (Production): every variable in `.env.example` except
  `TELEGRAM_DEV_BOT_*`, with `NEXT_PUBLIC_WEB_URL` set to the production URL. Mark the keys
  and secrets (`TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET`, `COINGECKO_API_KEY`,
  `SUPABASE_SERVICE_ROLE_KEY`, `FAUCET_SECRET_KEY`, `CRON_SECRET`) as *Sensitive*. `NEXT_PUBLIC_*`
  values are baked in at build time: redeploy after changing one.
- Apply every migration in `supabase/migrations/` (see `supabase/README.md`).
- After the first deploy, point the bot at it:
```bash
pnpm --filter @kolopot/bot set-webhook https://kolopot.vercel.app   # with the secret token
pnpm --filter @kolopot/bot set-webhook --info   # where it points and Telegram's last error
```

### Reminders (GitHub Actions)
Vercel's free cron runs once a day, so `.github/workflows/reminders.yml` calls
`GET /api/cron/reminders` every 6 hours instead. A group gets one reminder per circle per day
(Lagos time), once a round has been open for more than half its period and someone hasn't paid.
Repository secrets (Settings → Secrets and variables → Actions):
- `CRON_SECRET`: the same value as on Vercel.
- `REMINDERS_URL`: `https://kolopot.vercel.app/api/cron/reminders`.

Run it by hand from the **Actions** tab (**Reminders → Run workflow**). The optional
`test_circle` input checks only that circle and skips the half-period wait (still once a day).

## Pages
- `/c/<circle>`: public dashboard (no wallet needed): status, pot in USDC and ₦, turn order
  with paid/waiting, and a timeline of on-chain events linking to Solana Explorer.
- `/c/<circle>/value`: "Your pot in dollars and naira": the ₦ per USDC chart from CoinGecko
  (3M / 1Y / 3Y / All) and what members paid in, valued at each payment day's rate vs today.
- `/api/og/status/<circle>`: the status picture (PNG) to share, also sent by `/card`.

## Repo structure
```
programs/kolopot   Anchor program (Rust)
tests/             Program tests
packages/core      Chat-agnostic logic: circles, rates, linking
packages/bot       Telegram adapter (grammY)
apps/web           Next.js app, API routes, bot webhook
supabase/          Database migrations
docs/              Prompts, decisions, checklist, setup
```

## License
MIT

---
Market data provided by [CoinGecko](https://www.coingecko.com).
