# Kolopot

**Ajo / Esusu savings circles on Solana, run from your group chat.**
Everyone pays into a pot that no single person controls. Each round, the full pot goes to the next member automatically. Every amount is shown in USDC and Naira.

> Built for **Long Tail** — CoinGecko API × Superteam hackathon on Solana (Consumer Apps track). All code written from 1 Dec 2026 onward.

🚧 Work in progress. This README is filled in as the build progresses (see `docs/PROMPTS.md`, Prompt 15).

## Live links
- Web app: _TBD_
- Telegram bot: _TBD_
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

### Deployed webhook
```bash
pnpm --filter @kolopot/bot set-webhook          # points the bot at NEXT_PUBLIC_WEB_URL/api/telegram
pnpm --filter @kolopot/bot set-webhook --info   # where it points and Telegram's last error
```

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
