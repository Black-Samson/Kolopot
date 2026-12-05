# @kolopot/bot
Telegram adapter (grammY). It never touches Solana or Supabase directly: `createBot(core, { config })` gets a `BotCore` (see `src/core.ts`; `createCore()` is the real one, backed by `@kolopot/core`).

| File | What it does |
|---|---|
| `bot.ts` | `createBot(core, { config, devTools })`: all commands, wrapped in an error boundary (polite reply, token-free log). `COMMANDS` is the menu for `setMyCommands`. |
| `messages.ts` | Every message as a pure function. ₦ values carry "₦ rate as of … · Data provided by CoinGecko" (linked). If the rate is unavailable the message says so. |
| `links.ts` | Web links (`/link?nonce=`, `/create?…`, `/c/<circle>`, `/join`, `/pay`), `/newcircle` parsing, and signed create links (`verifyCreateLink`: HMAC keyed from the bot token, 24 h expiry). |
| `notify.ts` | `createNotifier(core, config)` → `notifyCircleCreated`, `notifyMemberJoined`, `notifyContribution`, `notifyRoundComplete`, `notifyPayout`, `notifyReminder`. Each re-reads the circle from the chain and posts to the circle's group. |
| `config.ts` | Zod env (`TELEGRAM_BOT_TOKEN`, `NEXT_PUBLIC_WEB_URL`) and `redact()` to keep the token out of logs. |

## Commands
| Command | Where | What happens |
|---|---|---|
| `/start` | private chat | Welcome + "Link your wallet" (fresh 10-minute link). `/start join_<chat>` sends the join link (deep link from the group). |
| `/newcircle` | group | Needs a linked wallet; refused while the group's circle is still running. Replies with a **Create a circle** button to the guided form (`/create`, signed link with no preset settings). |
| `/newcircle <name> <amount> <members> <weekly\|monthly>` | group | Shortcut: same checks, settings fixed in the signed link. |
| `/join` | group | DMs the join link (or the link-wallet step first). If the bot can't DM yet, replies with a "Get my join link" button. |
| `/pay` | group or private | **One message:** the Solana Pay QR photo, with the share in USDC and ₦, rate time, CoinGecko attribution, the test-circle note and the Solana Pay link (tap to copy) as its caption, and buttons **Pay my share** (our pay page) and **Open in Phantom** (for phones). Round-started and reminder messages use the same layout. Says if already paid / not a member / not started. In private chat it covers every circle you're in. |
| `/status` | group | Round X of N, ✅/⏳ per member (@username if linked), whose turn, pot in USDC and ₦, dashboard link. |
| `/card` | group | Sends the circle's status picture (`/api/og/status/<circle>`) with links to the dashboard and value card. Falls back to a link if Telegram can't fetch it (e.g. localhost). |
| `/faucet` | anywhere | Devnet only: 100 test USDC (+ a little SOL if the wallet is empty) to your linked wallet, once per 24 h. |
| `/help` | anywhere | How it works. |
| `/devattach <circle> [name]` | group, **local dev only** (dev runner, or `next dev` through the tunnel), group admins only | Attaches an existing devnet circle to the group. |
| `/devdetach` | same as above | Detaches the group's circle so a new one can be made. Nothing on-chain changes. |

Every message is sent with `parse_mode: "HTML"` (wallets in `<code>`, "CoinGecko" as a link). A test checks that every message is valid Telegram HTML, including with names containing `<`, `&` or quotes.

## Scripts
| Command | What it does |
|---|---|
| `pnpm dev:tunnel` (root) | Cloudflare quick tunnel to `localhost:3000`, writes the URL to `.dev/tunnel-url` (the web app's links use it), sets the webhook to it. Ctrl+C removes it. See `docs/LOCAL-TESTING.md`. |
| `pnpm --filter @kolopot/bot set-webhook [url\|--info\|--delete]` | Point the webhook at `NEXT_PUBLIC_WEB_URL` (or `url`) with `TELEGRAM_WEBHOOK_SECRET`; show or remove it. |

## Run it on your computer (long polling)
```bash
pnpm --filter @kolopot/bot dev     # reads the repo-root .env; Ctrl+C to stop
```
Needs `TELEGRAM_BOT_TOKEN`, `NEXT_PUBLIC_WEB_URL`, the Solana vars, CoinGecko and Supabase in `.env`. It sets the command menu and removes any webhook (long polling and webhooks can't run together). With a `localhost` web URL, Telegram refuses link buttons, so links are shown as text. If `pnpm dev:tunnel` is running, links use the tunnel URL instead. Usually you want `dev:tunnel` instead of this runner: it exercises the real webhook route.

```bash
pnpm --filter @kolopot/bot test        # unit tests (messages, parsing, handlers with a fake Telegram API, notifiers)
pnpm --filter @kolopot/bot typecheck
```
