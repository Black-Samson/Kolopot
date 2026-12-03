# @kolopot/bot
Telegram adapter (grammY). It never touches Solana or Supabase directly: `createBot(core, { config })` gets a `BotCore` (see `src/core.ts`; `createCore()` is the real one, backed by `@kolopot/core`).

| File | What it does |
|---|---|
| `bot.ts` | `createBot(core, { config, devTools })`: all commands, wrapped in an error boundary (polite reply, token-free log). `COMMANDS` is the menu for `setMyCommands`. |
| `messages.ts` | Every message as a pure function. ₦ values carry "₦ rate as of … · Data provided by CoinGecko" (linked). If the rate is unavailable the message says so. |
| `links.ts` | Web links (`/link?nonce=`, `/create?…`, `/c/<circle>`, `/join`, `/pay`) and `/newcircle` parsing. |
| `notify.ts` | `createNotifier(core, config)` → `notifyContribution`, `notifyRoundComplete`, `notifyPayout`, `notifyReminder`. Each re-reads the circle from the chain and posts to the circle's group. |
| `config.ts` | Zod env (`TELEGRAM_BOT_TOKEN`, `NEXT_PUBLIC_WEB_URL`) and `redact()` to keep the token out of logs. |

## Commands
| Command | Where | What happens |
|---|---|---|
| `/start` | private chat | Welcome + "Link your wallet" (fresh 10-minute link). `/start join_<chat>` sends the join link (deep link from the group). |
| `/newcircle <name> <amount> <members> <weekly\|monthly>` | group | Needs a linked wallet; refused while the group's circle is still running. Replies with a "Create the circle" link to `/create?…`. |
| `/join` | group | DMs the join link (or the link-wallet step first). If the bot can't DM yet, replies with a "Get my join link" button. |
| `/pay` | group or private | Pay link with the share in USDC and ₦. Says if already paid / not a member / not started. In private chat it covers every circle you're in. |
| `/status` | group | Round X of N, ✅/⏳ per member (@username if linked), whose turn, pot in USDC and ₦, dashboard link. |
| `/help` | anywhere | How it works. |
| `/devattach <circle> [name]` | group, **dev runner only**, group admins only | Attaches an existing devnet circle to the group. |

## Run it on your computer (long polling)
```bash
pnpm --filter @kolopot/bot dev     # reads the repo-root .env; Ctrl+C to stop
```
Needs `TELEGRAM_BOT_TOKEN`, `NEXT_PUBLIC_WEB_URL`, the Solana vars, CoinGecko and Supabase in `.env`. It sets the command menu and removes any webhook (long polling and webhooks can't run together). With a `localhost` web URL, Telegram refuses link buttons, so links are shown as text.

```bash
pnpm --filter @kolopot/bot test        # unit tests (messages, parsing, handlers with a fake Telegram API, notifiers)
pnpm --filter @kolopot/bot typecheck
```
