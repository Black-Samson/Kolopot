# Decisions log

Short records of why things are the way they are. Add new entries at the bottom.

## 2026-12-02 — Product: Ajo circles, not a dashboard
The obvious ideas (token safety checks, tokenized-stock screeners, PnL reports) are the organisers' own example ideas and already have many entries. Ajo/Esusu savings circles have no Solana product, and no official example covers them. Kolopot's core promise is trust: the pot sits in a program, not with a collector.

## 2026-12-02 — Track: Consumer Apps
People use Kolopot to do something (save and get paid out), not to read data. The track's test, "could someone new to crypto use it without help", fits our audience.

## 2026-12-02 — Telegram first, WhatsApp later
WhatsApp Cloud API Groups: max 8 participants, only groups created via the API, requires an Official Business Account. Unofficial libraries risk number bans. Telegram bots join any group with no approval. The chat logic is a separate adapter (`packages/bot`) so WhatsApp can be added (DM-based, plus a shareable status image).

## 2026-12-02 — CoinGecko must be core
Projects that only mention CoinGecko aren't eligible for prizes. CoinGecko powers: live ₦ amounts everywhere, the ₦/USDC history card, the shareable status image, and (stretch) pre-payment checks for non-USDC tokens.

## 2026-12-02 — Honest naira data
CoinGecko public endpoint, checked 2 Dec 2026: 1 USDC = ₦1,447.92 (3 Dec 2025) → ≈ ₦1,357.10 (2 Dec 2026). The naira **strengthened ~6.3%** over those 12 months. We don't claim "USDC beat the naira" — we show the real curve for the window the user picks. CoinGecko's ₦ rate is the official side; P2P was ≈ ₦1,438 buy / ₦1,441 sell (+5.22%) the same day. No free documented P2P API was found, and Binance delisted all NGN P2P pairs on 28 Feb 2024, so P2P is manual entry only, always labelled with source and time.

## 2026-12-02 — Chain is the source of truth
Payments, pot size, rounds and payout order are read from the program. Supabase only stores mappings, nonces and caches. API routes re-read the chain instead of trusting the client.

## 2026-12-02 — Devnet, USDC only, simple rules in v1
No penalties, collateral or custom payout order in v1. A missed payment blocks the round and the bot names who it's waiting on.

## 2026-12-03 — Anchor 1.2.2 with `@anchor-lang/core`
Latest stable Anchor is 1.2.2 (pinned with Solana CLI 4.1.2 in Anchor.toml). Its TS client is `@anchor-lang/core`, the renamed successor to `@coral-xyz/anchor`, which stopped at 0.3x. We use the client that matches the program's Anchor version instead of mixing a 0.3x client with a 1.x program. It still depends on `@solana/web3.js` 1.x (checked: `^1.69.1`), so the rest of the stack is unchanged. Tests use the mocha TS template (Anchor 1.x defaults to Rust LiteSVM tests). `pnpm anchor-test` runs against a local validator (`--validator legacy`, i.e. `solana-test-validator`, which ships with the Solana CLI; Anchor 1.x defaults to surfpool, which would be an extra install); deploying to devnet is a separate, deliberate step.

## 2026-12-03 — Program v1 details not covered by CLAUDE.md
- **Mint is an account passed to `create_circle`, not hardcoded.** Local tests can't mint real devnet USDC, so tests create their own 6-decimal mint. The app always passes devnet USDC; the circle stores the mint and every later instruction checks it (`has_one = mint`).
- **Classic SPL Token program only** (devnet USDC uses it). Token-2022 isn't accepted.
- **`circle_id` is chosen by the caller.** Together with the admin's key it makes the circle's address, so one admin can run many circles.
- **The circle account is allocated for 20 members up front.** Joining never needs a resize, and joiners pay no rent; the admin pays it once and gets it back on `close_circle`.
- **`payout` accepts any token account of the circle's mint owned by `members[current_round]`** (not only their associated token account). Wrong owner or wrong mint fails with `WrongRecipient`. The account must already exist; a member who contributed already has one.
- **`create_circle` rejects** `contribution_amount * max_members` overflowing u64 (`InvalidAmount`) and `period_seconds <= 0` (extra error `InvalidPeriod`). Extra errors: `CircleNotActive` (contribute/payout before the circle is full or after it ends) and `MathOverflow`.
- **`period_seconds` and `round_start_ts` are not enforced on-chain** in v1. They're stored for reminders and the UI; a late payment still blocks the round, as planned.

## 2026-12-03 — close_circle: open circles and stray tokens
- **`close_circle` works when the circle is `Open` or `Completed`**, never `Active`. An admin can cancel a circle that hasn't filled, even if some members joined: `contribute` only works once a circle is `Active`, so no member money can be in the vault. Rent for the circle and vault goes back to the admin.
- **Stray tokens are swept to the admin.** Anyone can send tokens straight to a vault; `payout` only pays exactly `amount × members`, so extras would stay behind and the token program refuses to close a non-empty account. `close_circle` first sends whatever is left to the admin's token account for the mint (`admin_token_account`, which must exist — clients prepend an idempotent create-ATA instruction), then closes the vault.
- Errors: `CircleNotCompleted` is renamed `CircleNotClosable` (the old name would be wrong now), and `VaultNotEmpty` is removed (it can no longer happen). New event `CircleClosed { circle, swept_amount }`.

## 2026-12-03 — packages/core (Prompt 4)
- **IDL is copied into `packages/core/src/idl/`** and committed. `target/` is gitignored, and Vercel can't run `anchor build`. Refresh with `pnpm --filter @kolopot/core sync-idl`.
- **`BN` is imported from `bn.js`, not `@anchor-lang/core`.** The Anchor client's CommonJS build doesn't expose `BN` as a named ESM export, so `import { BN } from "@anchor-lang/core"` fails under Node ESM (tsx). Same class, direct import.
- **Builders return legacy `Transaction`s** with a recent blockhash and the user as fee payer. Wallet adapter and Solana Pay both accept them; no lookup tables are needed for 2 instructions.
- **USDC accounts are created idempotently** in join (member), contribute (member) and payout (recipient, rent paid by whoever releases the pot). The program requires the recipient's account to exist; this way "Release the pot" never fails because of it.
- **Pot size = contribution × max members.** Once a circle is active, members = max members, so it equals what `payout` sends.
- **Devnet test circles use a test USDC mint** created by the admin wallet, because devnet USDC only comes from Circle's web faucet. The app itself still uses `NEXT_PUBLIC_USDC_MINT`.

## 2026-12-03 — Rates module (Prompt 5)
- **One CoinGecko client per process** with a sliding-window limit of 250 requests/min (half the plan's 500), 3 retries with exponential backoff on 429/5xx/network errors, and no retries on other 4xx.
- **No stale fallback.** If CoinGecko fails after the cache has expired, the call throws; the UI says the rate is unavailable rather than showing an old rate as current.
- **History is returned exactly as CoinGecko sends it** (nulls dropped, sorted). For `{ days }` we pass `interval=daily`; for `{ from, to }` CoinGecko picks the granularity (daily for windows over 90 days). Range cache keys are rounded to the UTC day.
- **Checked 3 Dec 2026 with the Pro key** (`check-coingecko`): days=365 runs 4 Dec 2025 ₦1,447.22 → 3 Dec 2026 ₦1,355.52 (−6.34% ₦ per USDC: the naira strengthened). days=max starts 4 Oct 2018 at ₦356.96 (+279.74% to today). 2023-01-01 → today: ₦447.38 → ₦1,355.52 (+202.99%). The window decides the story, so the value card must let the user pick it and describe it from the numbers.

## 2026-12-03 — Supabase schema + wallet linking (Prompt 6)
- **RLS on, zero policies, and the default `anon`/`authenticated` table grants revoked.** Only the server's secret key (which bypasses RLS) can touch Kolopot's tables. Grants to `service_role` are explicit, so it works on projects that don't grant public-schema tables to it by default.
- **New `sb_secret_…` keys and legacy `service_role` JWTs both accepted**, under `SUPABASE_SERVICE_ROLE_KEY` or `SUPABASE_SECRET_KEY`. A `sb_publishable_…` key is refused at startup with a clear message (it would read nothing under our RLS and fail later more confusingly).
- **`kolopot_rls_status()` SQL function** (security invoker, reads only `pg_catalog`, execute granted to `service_role` only) lets `check-supabase` confirm RLS and the policy count from code. The Data API doesn't expose the catalog otherwise.
- **The existence check uses a GET with `limit(0)`, not a HEAD count.** Found while testing: PostgREST answered a HEAD request with 204 for a table that doesn't exist, so a HEAD-based check passed on an empty project.
- **Linking order:** validate input → nonce exists / unused / unexpired → verify signature → wallet not owned by another user → consume nonce with one conditional `UPDATE … WHERE used_at IS NULL AND expires_at > now` (so two requests at once can't both use it) → upsert the user. A bad signature doesn't burn the nonce, so the real owner can retry with the same link.
- **A user can re-link** (the new wallet replaces the old). A wallet linked to another Telegram user is refused (`wallet_taken`). The signed message contains only the nonce.
- **Linking has no in-memory fallback:** on Vercel the nonce is made in one invocation and checked in another, so it needs Supabase.

## 2026-12-03 — Telegram bot (Prompt 7)
- **`createBot(core, { config })` takes a `BotCore` interface,** not the core module itself. The real one (`createCore()`) is a thin wrapper over `@kolopot/core`; tests pass fakes, and the bot can't reach Solana or Supabase any other way.
- **Every handler runs in a grammY error boundary.** `bot.catch` only works for long polling; `handleUpdate` (which the webhook uses) rethrows, which would make the route return 500 and Telegram resend the update. The boundary logs with the token redacted and replies "Sorry, something went wrong".
- **Chat ↔ circle lives in core's `chats.ts`** (Supabase `circles` table). A group's circle is the most recently attached one. `/newcircle` is refused while that circle is Open or Active.
- **Usernames:** the bot keeps `users.telegram_username` up to date when a *linked* user sends a command (update-only, so people who never linked aren't stored). Unlinked members show as a short wallet.
- **`/join` sends the link in a private chat.** A bot can only message people who started it, so on a 403 the group gets a `t.me/<bot>?start=join_<chat>` button that sends the join link once they press Start.
- **`/newcircle` links carry `chat`, `by` and `wallet` as plain query parameters.** They're only a starting point: the Prompt 8 confirm route must check on-chain that the circle exists and its admin is `by`'s linked wallet, and that `by` is a member of `chat` (getChatMember), before storing the mapping. Otherwise anyone could attach a circle to any group.
- **₦ values are never invented.** If CoinGecko fails, messages say "₦ value unavailable right now" and drop the attribution line. Whenever a ₦ value is shown, "₦ rate as of … · Data provided by CoinGecko" (linked) is under it.
- **Circles on a mint other than `NEXT_PUBLIC_USDC_MINT` are labelled** "Test circle: devnet test tokens, not real USDC" (the devnet:setup circle uses a test mint).
- **Local dev uses long polling** (`pnpm --filter @kolopot/bot dev`) with the dev-only `/devattach <circle>` (group admins only). It's never registered in the webhook. Telegram refuses URL buttons that point at `localhost`, so with a local `NEXT_PUBLIC_WEB_URL` the links go in the message text.
- `TELEGRAM_BOT_USERNAME` isn't needed by the bot (grammY reads its own username from `getMe`); it stays in `.env.example` for the web app.

## 2026-12-03 — Web app, confirmations and local testing (Prompt 8)
- **The server builds every transaction** (`POST /api/tx/build`, and `/api/pay/[circle]` for Solana Pay) after checking the circle on-chain, so people get "You've already paid this round" instead of a failed wallet simulation. The browser only signs. It signs with `signTransaction` and sends to our own RPC, so the transaction always goes to devnet whatever network the wallet shows.
- **`/newcircle` links are signed** (HMAC-SHA256, key derived from the bot token, 24 h expiry). This closes the gap from Prompt 7: `/api/circles/confirm` accepts a circle only if the link's signature is valid (so `chat` and `by` really came from the bot), the transaction's `CircleCreated` event names the circle, the circle's on-chain admin is the wallet `by` has linked now, and amount, seats and period match the link. A circle already attached to another group, or a group with a running circle, is refused. No `getChatMember` call is needed: the bot only issues the link to the person who sent the command in that group.
- **Confirmations never trust the browser.** `/api/tx/confirmed` takes only a signature, fetches the transaction, and decodes our program's events with Anchor's `EventParser` (it follows the invoke stack, so another program can't fake our log lines). Each signature is announced once (`processed_txs`, migration 0002); if sending the announcement fails, the claim is released so a retry works.
- **Solana Pay uses a reference key.** `@solana/pay` 0.2.6 (web3.js 1.x; 1.x moved to `@solana/kit`). The pay page puts a random `reference` in the transaction-request URL; the server adds it as an extra read-only key on the `contribute` instruction (the program ignores it, checked by simulation on devnet); the page polls `findReference` and reports the signature, so QR payments are announced too.
- **Devnet faucet** (`requestTestUsdc`): a dedicated keypair (`FAUCET_SECRET_KEY`, made by `faucet:setup`) is the mint authority of our own test mint (`NEXT_PUBLIC_TEST_USDC_MINT`). It can't run on mainnet: it requires `NEXT_PUBLIC_SOLANA_CLUSTER=devnet` **and** the RPC's genesis hash to be devnet's **and** the mint's on-chain authority to be the faucet key, and refuses mainnet USDC outright. Only wallets linked to a Telegram user can claim; one claim per wallet per 24 h, recorded atomically by `kolopot_claim_faucet()`. Wallets with < 0.02 SOL also get 0.05 devnet SOL for fees.
- **New circles use the test mint on devnet when it's configured** (`defaultCircleMint()`), so anyone can test with the faucet. They're labelled "Test circle" everywhere (mint ≠ `NEXT_PUBLIC_USDC_MINT`).
- **One `.env` at the repo root for Next too.** `next dev/build/start` run through `apps/web/scripts/next-with-env.mjs`, which calls `process.loadEnvFile` and starts Next. Loading it in `next.config.ts` didn't reach the route workers, and Node's `--env-file` flag is rejected because Next passes flags on via `NODE_OPTIONS`.
- **Local testing = webhook through a Cloudflare quick tunnel** (`pnpm dev:tunnel`), not long polling: it exercises the real `/api/telegram` route and needs only two terminals. The tunnel URL is written to `.dev/tunnel-url`; in development the server reads it on every request, so a new tunnel URL needs no restart. `allowedDevOrigins` allows `*.trycloudflare.com` (dev only).
- **Phones:** Telegram's in-app browser has no wallet, so the wallet panel offers "Open in Phantom / Solflare" deep links (`phantom.app/ul/browse/…`, `solflare.com/ul/v1/browse/…`) that reopen the page in the wallet's own browser.
- **Creating a circle costs ~0.003 SOL** of refundable rent (circle account sized for 20 seats ≈ 0.0023 SOL + vault ≈ 0.0008 SOL), measured on devnet.

## 2026-12-04 — Easier for non-crypto users (before Prompt 9)
- **`/newcircle` with no arguments opens a guided form** on `/create`. The signed link then covers only who and where (`chat`, `by`, `wallet`, `exp`); the admin picks the settings on the page. The server checks them with the same `validateCircleSettings()` as the typed shortcut (name 1–32, 0.01–1,000,000 USDC in whole cents, 2–20 members, weekly/monthly), and `/api/circles/confirm` still requires the on-chain circle to match them and its admin to be `by`'s linked wallet. A form link can't be turned into a preset link or moved to another group (different signed text). The typed shortcut is unchanged.
- **Amounts are typed in naira by default** and converted with the live CoinGecko rate (rate and time shown, with attribution). The on-chain amount is USDC, rounded to whole cents; the summary says "Naira values change with the exchange rate." If the rate is unavailable, only USDC entry is offered: no made-up conversion.
- **`/devdetach`** (group admins only) removes the group ↔ circle mapping; nothing on-chain changes. `/devattach` and `/devdetach` are on in the webhook bot only when `NODE_ENV === "development"` (`next dev`), never on Vercel.
- **Paying on a phone: what the docs actually say (checked 3–4 Dec 2026).**
  - Telegram Bot API: an inline button's `url` is "HTTP or tg:// URL", so a `solana:` link **cannot** be a Telegram button.
  - Phantom's current docs document the universal link `https://phantom.com/ul/browse/<url>?ref=<ref>` (opens a page inside Phantom's browser) and recommend `phantom.com` for new links. They say nothing about Solana Pay transaction requests, the `solana:` scheme, QR scanning of payment requests, iOS specifics or Telegram.
  - The only Phantom statement on Solana Pay is the 2022 blog post "Introducing Phantom Deeplinks": "Phantom will now open a transaction preview when a user both clicks on a `solana:` link or scans it with their camera app." It says "Phantom mobile", not iOS specifically, and it's from 2022.
  - The Solana Pay spec site and SPEC.md were unreachable (DNS failure / 404), so we rely on the `@solana/pay` README and library: transaction requests are `solana:<https link>`, and the link is URL-encoded when it has a query string.
  - **So nothing documented guarantees that a `solana:` link opens Phantom from Telegram's in-app browser on iOS.** The browse universal link is the only documented, current mechanism.
- **What we ship, given that:** the `/pay` message (and the group's round-started / reminder posts) has **Pay with Phantom** = the documented browse link to the pay page, plus **Other ways to pay** = the page itself, plus a **QR image** of the Solana Pay request (for Telegram on a computer: scan with the phone camera or Phantom). On the pay page, a phone with no wallet in the browser gets a **Pay with Phantom** `solana:` button first (no connect step, per the 2022 blog), with **Open in Phantom / Solflare** right under it as the fallback. Inside Phantom's browser (or on a desktop with the extension) it's the normal Pay button; `autoConnect` is on, so a returning user isn't asked to connect again. Which of these works on the user's iPhone gets recorded here after the test.
- **Solana Pay payments are announced even with no page open.** `POST /api/pay/[circle]` adds a reference key (the page's, or a fresh one: the Telegram QR has none), and after responding uses Next's `after()` to watch that key for ~100 s (`maxDuration = 120`; raised to ~180 s / 240 for Vercel, see 5 Dec); when the payment lands it runs the same checks and announcement as `/api/tx/confirmed` (shared `announceTx`, deduplicated by `processed_txs`). Best effort by design (Next: `after` "isn't retried"); a missed announcement loses nothing, since who paid is always read from the chain. Verified on devnet: a wallet-style GET/POST without a reference, then sign and send; the server recorded the signature 5 s after it confirmed.
- **The Telegram QR is rendered on the server** with `qrcode` (PNG, `sendPhoto`); `@solana/pay`'s `createQR` needs a browser. It's only sent when the web URL is public (Phantom must reach it).

## 2026-12-05 — Deploy to Vercel (Prompt 13, done before 9–12)
- **Why now:** the bot only answered while a terminal on the PC kept the tunnel open. On Vercel it runs as the webhook inside the web app, always on.
- **Project setup:** created with the Vercel CLI and API: Root Directory `apps/web`, Next.js, Node 22.x, files outside the root directory included (workspace packages). Connected to GitHub, so every push to `main` deploys. Deploys come from GitHub, not from the local folder: `vercel deploy` uploads the working folder and ignores `.gitignore` (it tried to read `.anchor/test-ledger`), so `.vercelignore` now excludes `.env*`, `keypairs/`, `target/` etc. as a safety net.
- **Env vars:** set via the Vercel API from `.env` by a script that prints names only. Keys and secrets are type *sensitive* (write-only). `NEXT_PUBLIC_WEB_URL = https://kolopot.vercel.app`. `CRON_SECRET` was a placeholder: replaced with 32 random bytes (base64url). `TELEGRAM_DEV_BOT_*` are never set on Vercel.
- **What changes on serverless:** a Vercel function lives only while it handles a request. The one piece that waited in the background was the Solana Pay watcher. It already ran inside the request with Next's `after()` (Vercel's `waitUntil`), not as a separate process, so it works on Vercel as long as the function may run long enough. Vercel Hobby with Fluid compute allows up to 300 s (Fluid is the default for new projects since 23 Apr 2025; `apps/web/vercel.json` sets `"fluid": true` to be explicit). The watcher now checks for 180 s (`maxDuration = 240`), since approving in Phantom can take over 100 s. Waiting between checks isn't billed as active CPU. Still best effort: who paid is always read from the chain.
- Nothing else depended on a long-running process: module-level caches (bot, Supabase client, RPC connection) are rebuilt per instance, and dedupe (`processed_txs`), links and caches live in Supabase. The tunnel-URL file is only read when `NODE_ENV !== "production"`.
- **Local testing vs production:** `dev:tunnel` used to point the one bot's webhook at the tunnel, which would steal it from Vercel. Now local testing uses a second bot (`TELEGRAM_DEV_BOT_TOKEN`, `TELEGRAM_DEV_BOT_USERNAME`): `next-with-env.mjs dev` swaps it in for `next dev`, and `dev:tunnel` / `dev:bot` swap it in or refuse to start (unless `--prod-bot`). Same Supabase and devnet; wallet links are per Telegram user, so they carry over between bots.
- **Reminders (Prompt 12, not built yet):** the GitHub Actions workflow will need `CRON_SECRET` and the URL `https://kolopot.vercel.app/api/cron/reminders` as repo secrets.

## 2026-12-05 — Live test on production (iPhone)
- **Full cycle worked on https://kolopot.vercel.app** (tested by Odefunso): create, join, both members paid, pot released. No local terminals involved.
- **"Pay with Phantom" on iPhone asked to connect first**, for both buttons:
  - the Telegram button under `/pay` (Phantom browse universal link → pay page in Phantom's browser): connect, then pay. As expected.
  - the pay page's `solana:` button under "Other ways to pay": also asked to connect first. This does **not** match the 2022 Phantom blog's "transaction preview" claim (see 4 Dec); on this iPhone it did not go straight to the payment.
- So on iPhone both routes end in the same connect → pay → approve steps, and both worked. No code change for now. Not tested: whether a returning user skips the connect step on the second payment (`autoConnect` is on).
