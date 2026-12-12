# Kolopot

**Ajo / Esusu savings circles on Solana, run from your Telegram group or straight from the website. Nobody holds the pot, every payment is on-chain, and every amount is shown in naira.**

| | |
|---|---|
| 🌐 Web app | **https://kolopot.vercel.app** (Solana devnet) |
| 🧭 No Telegram? | **[kolopot.vercel.app/start](https://kolopot.vercel.app/start)**: connect a wallet, get test money, start a circle and share the invite |
| 🤖 Telegram bot | **[@Kolopot_bot](https://t.me/Kolopot_bot)** — add it to a group and send `/newcircle` |
| ⛓️ Program (devnet) | [`GZdgwNqrftaedYB3rNPXnXU2ivHoTrR874Fpw5aN7bKz`](https://explorer.solana.com/address/GZdgwNqrftaedYB3rNPXnXU2ivHoTrR874Fpw5aN7bKz?cluster=devnet) |
| 👀 Live circle (devnet, mid-round) | [kolopot.vercel.app/c/fnEu…KK4y](https://kolopot.vercel.app/c/fnEu38L2GPoGMZtQv9Mj9wu2iEmxnHMgPLGPxYkKK4y): round 1 paid out, round 2 waiting on one member |
| 🎬 Demo video (3 min) | _link coming_ |

> Built for **Long Tail** (CoinGecko API × Superteam Earn, Solana), Consumer Apps track.

---

## The problem
Ajo (Yoruba) or Esusu is how millions of Nigerians save: a group pays a fixed amount every week or month, and each round one member takes the whole pot. It works on trust in one person, the collector, who holds everyone's money. When a collector disappears or "borrows" the pot, there is no record and no way to get it back. And because people think in naira but prices move, nobody can easily see what their savings are really worth.

## How it works
1. **Start:** someone sends `/newcircle` in the group, picks an amount in naira (or ₦, R, $, £, € on the website; at least 0.50 USDC per person), the number of people, and weekly or monthly. Their wallet creates the circle on Solana.
2. **Join:** members tap the link, connect Phantom or Solflare, and take a seat. Payout order is join order. When the last seat fills, round 1 starts.
3. **Pay:** each round the bot posts **Pay my share**. Everyone pays the same USDC amount into a vault that **only the program controls**. The bot announces each payment in the group.
4. **Pot released:** once everyone has paid, anyone in the group can tap **Release the pot**. The program sends the full pot to that round's member, and the next round starts.
5. **Proof:** the dashboard shows who paid, whose turn it is, each member's on-time record and every transaction, linked to Solana Explorer. The value card shows the pot in USDC and ₦ using CoinGecko's real rate history.

### Everything also works on the website
- **Start on the web** (`/start`): connect Phantom or Solflare, tap **Get test money** (same limits as `/faucet`), create a circle, then share the invite link, QR code, or WhatsApp / Telegram / X buttons. Link it to a Telegram group later with `/attach <circle>` (checked on-chain: only the circle's admin can attach it).
- **My circles** (`/me`): every circle your wallet runs or belongs to.
- **Savings goal:** a label, category (Rent, School fees, Business, Wedding, Other) and target date, with a progress bar.
- **Save in dollars (USDC) or naira (cNGN):** naira circles use a devnet test cNGN token (1 cNGN = ₦1 face value). The value page shows the **real** cNGN's peg health and liquidity on Solana mainnet from CoinGecko, labelled as mainnet market data.
- **Display currency:** ₦ by default, or R, $, £, € (only currencies CoinGecko supports), remembered in your browser. The create form takes the amount in that currency and shows the exact USDC it fixes.
- **Light / dark:** System, Light or Dark from the top bar (or the menu on a phone), remembered in your browser, applied before the page paints.
- **Private circles:** names and wallets are hidden from non-members on the website. Members unlock by signing a message. Payments are still public on Solana; the page says so.
- **On-time record:** "On time in 4 of 5 rounds" per member, computed only from the program's events.
- **Where this data comes from:** a drawer listing each CoinGecko call with its parameters, fetch time and a short response hash. Tap any converted amount to see the rate, its time and the endpoint it came from.

```mermaid
flowchart LR
  subgraph TG[Telegram group]
    U[Members] -- /newcircle /join /pay /status /card --> BOT
  end
  subgraph Vercel[Next.js on Vercel]
    BOT[Bot webhook<br/>packages/bot] --> CORE[packages/core<br/>circles · rates · linking · tx builders]
    WEB[Web pages<br/>link · create · join · pay · dashboard · value card] --> API[API routes<br/>tx build · Solana Pay · confirm · cron]
    API --> CORE
  end
  U -- opens links on phone --> WEB
  WEB -- wallet signs --> W[Phantom / Solflare]
  W -- transactions --> P[(Kolopot program<br/>circle PDA + USDC vault)]
  CORE -- reads state + events --> P
  CORE -- ₦ rates + history --> CG[CoinGecko API]
  CORE -- wallet ↔ Telegram, chat ↔ circle, caches --> SB[(Supabase)]
  GH[GitHub Actions<br/>every 6 h] -- reminders --> API
```

**The chain is the source of truth for money.** Who paid, the pot, the round and the payout order are always read from the program accounts. Supabase only stores mappings (Telegram user ↔ wallet, group ↔ circle), one-time link codes and caches. `packages/core` has no Telegram code, so another chat app can be added as a new adapter package.

## How CoinGecko API is used
CoinGecko is how every amount reaches people in the currency they think in. Every place a CoinGecko number appears says **"Data provided by CoinGecko"** (linked to coingecko.com) and the time of the rate.

| Endpoint | What it powers | Caching |
|---|---|---|
| `GET /simple/price?ids=usd-coin,solana&vs_currencies=ngn,usd&include_last_updated_at=true` | Every live ₦ amount: the create form (type the amount in ₦, see the exact USDC), join, pay buttons ("≈ ₦… · rate as of …"), dashboard, bot messages, the `/card` status picture | 60 s |
| `GET /coins/usd-coin/market_chart?vs_currency=ngn&days=90\|365\|1095\|max` | Value card chart: ₦ per USDC over 3M / 1Y / 3Y / All, with a one-line summary computed from the first and last points | 24 h |
| `GET /coins/usd-coin/market_chart/range?vs_currency=ngn&from=…&to=…` | Value card "₦ when paid": each on-chain payment is priced at CoinGecko's rate for that day (never a later one) and compared with today | 24 h |
| `GET /simple/price?ids=usd-coin&vs_currencies=ngn,zar,usd,gbp,eur&include_last_updated_at=true` | The display currency picker (₦, R, $, £, €) and the tap-an-amount explanation | 60 s |
| `GET /simple/supported_vs_currencies` | Checked once by hand to pick the picker's currencies (GHS and KES are not supported, so they aren't offered) | n/a |
| `GET /simple/price?ids=compliant-naira&vs_currencies=ngn,usd&include_last_updated_at=true` | cNGN peg check: price vs ₦1 and how far off peg | 60 s |
| `GET /onchain/simple/networks/solana/token_price/{USDC},{cNGN}?include_24hr_vol=true&include_total_reserve_in_usd=true` | "Peg check on Solana": DEX prices of the real (mainnet) USDC and cNGN, plus cNGN 24 h volume | 5 min |
| `GET /onchain/networks/solana/tokens/{cNGN}/pools` | "cNGN liquidity on Solana": top pools and total liquidity (mainnet) | 5 min |

Mainnet mints: USDC `EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v`, cNGN `3jiqwBQVRC5zRwHyqvnkQurebJ5RNxg3F5fXMwaxgkv8` (from CoinGecko's `platforms.solana`). Our circles run on devnet test tokens, which have no market; the on-chain cards say so.

**No API key? It still runs.** Leave `COINGECKO_API_KEY` empty and the app uses CoinGecko's public endpoint (`https://api.coingecko.com/api/v3`, no key, ~20 calls/min). Rates, history and the cNGN peg all work. Only the two `/onchain/...` cards need a key; without one they say "needs a CoinGecko API key" instead of guessing.

Caching: an in-memory layer in front of a Supabase `rate_cache` table, shared by all Vercel instances. Calls go through one client with timeouts, retries with backoff on 429/5xx, and a rate limiter. The key is sent only as a header (`x-cg-pro-api-key`); base URL and header name are configurable (`COINGECKO_BASE_URL`, `COINGECKO_API_KEY_HEADER`). If CoinGecko can't be reached, the app says "₦ value unavailable" instead of guessing.

Check it yourself: `pnpm --filter @kolopot/core check-coingecko` prints the live rate and the window numbers.

## How Solana is used
An Anchor program (`programs/kolopot`) holds every circle's money. No person, including the admin, can move it except by the rules below. While Kolopot is on devnet the program is still upgradeable by its deployer (upgrade authority `GExo…j3ym`).

| Instruction | Who | What it does |
|---|---|---|
| `create_circle` | admin | Sets amount, seats (2–20), period, mint; creates the vault. Status **Open**. The admin does not auto-join. |
| `join_circle` | any wallet | Takes the next seat (payout order = join order). The last seat sets status **Active** and starts round 1. |
| `contribute` | member | Moves exactly `contribution_amount` USDC into the vault; marks the member paid for this round. Paying twice is refused. |
| `payout` | anyone (permissionless) | Only when every member has paid: sends `amount × members` to `members[current_round]`, then starts the next round. After the last round: **Completed**. |
| `close_circle` | admin | Only when Open or Completed (never while money is in play). Returns rent; stray tokens go to the admin. |

Events: `CircleCreated`, `MemberJoined`, `Contributed`, `PaidOut`, `CircleCompleted`, `CircleClosed`. The dashboard timeline and the group announcements are decoded from these.

- **PDA + vault:** circle account at `["circle", admin, circle_id (u64 LE)]`. The vault is the circle PDA's associated token account for the mint, so only the program can sign for it. Every instruction checks the PDA seeds, `has_one = mint`, the vault ATA, and for `payout` that the recipient account belongs to the right member and mint.
- **Transactions:** the server builds unsigned transactions after checking the circle on-chain; the member's wallet signs. The server then re-reads the transaction's events from the chain before announcing anything in the group.
- **Wallets:** `@solana/wallet-adapter` (Phantom, Solflare) on desktop; on a phone the pay page opens Phantom or Solflare directly.
- **Solana Pay:** `/api/pay/<circle>` is a [transaction request](https://docs.solanapay.com/spec#specification-transaction-request) endpoint. `/pay` in the chat also sends a QR, so any Solana Pay wallet can pay, and the payment is announced when it lands.
- **Wallet linking:** the member signs a one-time message (no transaction, no fee) to prove they own the wallet.
- **Devnet test money:** a **Get test money** button / `/faucet` mints our own 6-decimal test USDC (and test cNGN, if configured), once per wallet per 24 h, devnet only, enforced in code. On the website a wallet without Telegram proves ownership by signing a message, and each network address can claim for at most 5 wallets a day. Circles on test tokens are labelled "Test circle".
- **Web-created circles:** the server builds `create_circle` and returns a signed ticket; after the wallet signs, it checks the ticket, the `CircleCreated` event and the account on-chain before saving the circle's name and goal.
- **On-time record and private-circle unlock** are read from the chain: membership is checked against the circle account, timing against `MemberJoined` / `Contributed` / `PaidOut` events.

## Why Telegram first
WhatsApp is where most Ajo groups live, but WhatsApp's official Groups API caps groups at **8 participants**, only works for groups **created through the API**, and requires an **Official Business Account**. Real Ajo groups are bigger than 8 and already exist, so a WhatsApp bot can't join them. Telegram bots can join any group of any size.

The chat logic is in a separate adapter (`packages/bot`), and everything else (`packages/core`) is chat-agnostic. The planned WhatsApp path is **DM-based**: each member talks to the bot one-to-one, and the admin pastes a shareable status picture (already built: `/card` and `/api/og/status/<circle>`) into their existing group.

## Honest data
- **Official vs P2P rate.** CoinGecko's NGN rate is the official-side rate. Many Nigerians trade at the P2P (street) rate, which was about 5% higher on 2 Dec 2026. There is no verified free P2P API (Binance delisted NGN P2P in Feb 2024), so we don't invent one. A P2P rate is shown only if one was entered by hand, always labelled with its source and time. Today none is entered, so none is shown.
- **The naira strengthened this year.** On 5 Dec 2026, CoinGecko's 1-year window went from ₦1,450.58 to ₦1,356.61 per USDC: the naira **gained about 6.5%** against the dollar. Over CoinGecko's full history it went from ₦356.96 to ₦1,356.61 (+280%). Picking the window picks the story, so we don't pick it for you: the value card shows the real curve, you choose 3M / 1Y / 3Y / All, and the summary line is computed from the numbers ("naira strengthened", "naira weakened" or "barely moved").
- **No made-up numbers.** If a rate is unavailable, the app says so. "₦ when paid" uses only the rate on or before the payment day; if none is close enough, it shows nothing.

## Screenshots

<table>
  <tr>
    <td align="center"><img src="docs/media/01-group-chat.png" width="200" alt="Telegram group: /newcircle, members joining, pot released"><br><sub>Group chat</sub></td>
    <td align="center"><img src="docs/media/02-pay.gif" width="200" alt="Paying a share from a phone"><br><sub>Paying from a phone</sub></td>
    <td align="center"><img src="docs/media/03-dashboard.png" width="200" alt="Circle dashboard with turn order and on-chain timeline"><br><sub>Dashboard</sub></td>
    <td align="center"><img src="docs/media/04-value-card.png" width="200" alt="Value card: naira per USDC chart from CoinGecko"><br><sub>Value card</sub></td>
  </tr>
</table>

## Setup
Tested on Ubuntu (WSL2). You need **Node 22**, **pnpm 10** (`corepack enable`), and for the program tests **Rust**, **Solana CLI 4.1.2** and **Anchor 1.2.2** (pinned in `Anchor.toml`).

### 1. Install and build
```bash
git clone https://github.com/Black-Samson/Kolopot.git
cd kolopot
pnpm install
cp .env.example .env
pnpm build          # builds the web app; works with the placeholder .env
```

### 2. Fill in `.env`
Every variable is explained in `.env.example`. Only `NEXT_PUBLIC_*` values reach the browser, and none of them is a key.

| Variable | Where to get it |
|---|---|
| `SOLANA_RPC_URL`, `NEXT_PUBLIC_SOLANA_RPC_URL` | `https://api.devnet.solana.com` works; a free Helius devnet URL is faster (server one only) |
| `NEXT_PUBLIC_KOLOPOT_PROGRAM_ID`, `NEXT_PUBLIC_USDC_MINT` | Already set to the deployed devnet program and Circle's devnet USDC |
| `NEXT_PUBLIC_TEST_USDC_MINT`, `FAUCET_SECRET_KEY` | Filled in by `pnpm --filter @kolopot/core faucet:setup` (needs devnet SOL) |
| `COINGECKO_API_KEY` | Your CoinGecko Pro key. **Optional:** leave it empty and the app falls back to the public endpoint with no key (lower limits; the two on-chain cards show "needs a key") |
| `NEXT_PUBLIC_TEST_CNGN_MINT` | Optional. Filled in by `pnpm --filter @kolopot/core cngn:setup`; enables "Save in naira (cNGN)" |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME` | [@BotFather](https://t.me/BotFather) → `/newbot`, then `/setprivacy` → Disable |
| `TELEGRAM_WEBHOOK_SECRET`, `CRON_SECRET` | Any long random string (`openssl rand -hex 32`) |
| `TELEGRAM_DEV_BOT_TOKEN`, `TELEGRAM_DEV_BOT_USERNAME` | A second BotFather bot, for local testing only |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | supabase.com → new project → Project Settings → API Keys (the **secret** key, not the publishable one) |
| `NEXT_PUBLIC_WEB_URL` | `http://localhost:3000` locally |

Then apply `supabase/migrations/0001…0004` in order in the Supabase SQL editor (`supabase/README.md`), and check everything:
```bash
pnpm --filter @kolopot/core check-supabase    # tables exist, RLS on
pnpm --filter @kolopot/core check-coingecko   # live ₦ rate + history
pnpm --filter @kolopot/core faucet:setup      # devnet test-USDC mint (once)
```

### 3. Run it (website + bot, usable from your phone)
```bash
pnpm dev:web      # tab 1: Next.js on http://localhost:3000; the bot runs inside it as a webhook
pnpm dev:tunnel   # tab 2: free Cloudflare tunnel + points your dev bot's webhook at it
```
Add the dev bot to a Telegram group and send `/help`. A step-by-step test script (link → create → join → pay → release the pot) is in `docs/LOCAL-TESTING.md`; bot commands are in `packages/bot/README.md`.

### Deploy (Vercel, free plan)
- Vercel project: **Root Directory `apps/web`**, Next.js, Node 22.x, "Include files outside the root directory" on. Fluid compute is on (`apps/web/vercel.json`) so the Solana Pay watcher can run for up to ~4 minutes.
- Environment variables: everything in `.env.example` except `TELEGRAM_DEV_BOT_*`, with `NEXT_PUBLIC_WEB_URL` set to the production URL. Mark keys and secrets as *Sensitive*. Redeploy after changing a `NEXT_PUBLIC_*` value (they're baked in at build time).
- Point the bot at it: `pnpm --filter @kolopot/bot set-webhook` (check with `--info`). For the production bot this script can only set `https://kolopot.vercel.app/api/telegram`; it refuses to delete it or point it elsewhere, and local dev scripts refuse the production bot entirely.
- Webhook guard: `.github/workflows/webhook-guard.yml` runs every 2 hours. If the webhook is missing, wrong or showing recent errors, it sets it again (keeping pending messages), and it fails loudly if Vercel blocks `/api/telegram`. Repository secrets: `TELEGRAM_BOT_TOKEN` and `TELEGRAM_WEBHOOK_SECRET` (same as Vercel).
- Reminders: Vercel's free cron runs only daily, so `.github/workflows/reminders.yml` calls `/api/cron/reminders` every 6 hours. Repository secrets: `CRON_SECRET` (same as Vercel) and `REMINDERS_URL` (`https://kolopot.vercel.app/api/cron/reminders`). A group gets at most one reminder per circle per day (Lagos time).

## Tests
```bash
pnpm anchor-test                          # program: 24 tests on a local validator (full rotations, every refusal)
pnpm --filter @kolopot/core test          # core: 115 tests (rates, caching, linking, circles, faucet, on-time record, value card maths)
pnpm --filter @kolopot/bot test           # bot: 139 tests (every command and message, valid Telegram HTML)
pnpm --filter @kolopot/core e2e:web -- https://kolopot.vercel.app   # web-only flow on devnet against a deployment
pnpm lint                                 # web app
```
Secret scan: `gitleaks git .` reports no leaks over the full history (see `docs/DECISIONS.md`, "Pre-submission review").

## Repo structure
```
programs/kolopot/    Anchor program (Rust): circle PDA, USDC vault, 5 instructions
tests/               Program tests (Anchor, TypeScript)
packages/core/       Chat-agnostic logic: chain reads, tx builders, CoinGecko rates, linking, reminders
packages/bot/        Telegram adapter (grammY): commands, messages, group notifications
apps/web/            Next.js 16 app: pages, bot webhook, Solana Pay, tx build/confirm, cron, status picture
supabase/            SQL migrations (mappings, nonces, caches; RLS on everywhere)
.github/workflows/   Reminders every 6 hours
docs/                Decisions, local testing, setup, prompts, submission checklist, media
```

Pages: `/start` start on the web · `/me` my circles · `/c/<circle>` dashboard (no wallet needed) · `/c/<circle>/value` value card · `/c/<circle>/join` · `/c/<circle>/pay` · `/create` · `/link` · `/api/og/status/<circle>` status picture.

## Roadmap
- **WhatsApp adapter:** DM-based bot plus the shareable status picture for existing groups (see "Why Telegram first").
- **Penalties and collateral:** today a missed payment simply pauses the round, and the bot says who it's waiting on. Next: an optional deposit, and late fees decided by the group.
- **Custom payout order** (vote or draw) instead of join order.
- **P2P rate entry** by group admins, always labelled with its source and time.
- **On-chain privacy:** today a private circle hides names and wallets on our website only; payments are still public on Solana. Next: confidential transfers so amounts and members aren't readable on-chain.
- **Autosave:** pay your share automatically each round from a pre-approved allowance, so nobody blocks the round by forgetting.
- **SafeLock-style locks:** let a member keep their pot locked until a goal date (school fees, rent) instead of receiving it at once.
- **Mainnet:** real USDC after an independent audit of the program, with on-ramp guidance for naira.

## Built during the hackathon
All code in this repository was written from **1 Dec 2026** onward for Long Tail; the git history shows every step.

## License
[MIT](LICENSE)

---
Market data provided by [CoinGecko](https://www.coingecko.com).
