# Kolopot — Claude Code prompt pack

Run these prompts **in order**, one at a time, in Claude Code from the repo root (inside WSL).
Claude Code automatically reads `CLAUDE.md`, so every prompt can stay short.

**How to use each prompt**
1. Paste the prompt. Let it finish.
2. Check the "You verify" line yourself. Don't move on until it's true.
3. If something breaks, use the **Fix prompt** at the bottom instead of starting over.
4. Start a fresh Claude Code session (`/clear`) between phases to keep context clean.

**Timeline target** (hard stop 15 Dec, 23:59 UTC)

| Days | Prompts |
|---|---|
| 2–5 Dec | 0–3 (environment, program, tests) |
| 5–7 Dec | 4–6 (core, database, linking) |
| 7–9 Dec | 7–9 (bot, pay flow, dashboard) |
| 9–11 Dec | 10–12 (UI pass, value card, reminders) |
| 11–13 Dec | 13–14 (deploy, hardening) |
| 13–15 Dec | 15–16 (README, demo, submit) |

**Cut rule:** if Prompt 3 (program tests) isn't green by the end of 5 Dec, drop `close_circle` and any extras. The program comes first, always.

---

## Prompt 0 — Environment check

```
Read CLAUDE.md. Then check my environment for this project and tell me exactly what's missing, without installing anything yet:
- Am I inside WSL2 Ubuntu?
- Versions of: rustc, cargo, solana, anchor (and avm), node, pnpm, git.
- `solana config get` — is it pointed at devnet? Does a keypair exist and what's its devnet SOL balance?

Then give me the exact install commands for anything missing, in order, for WSL Ubuntu. Use the official installers (Anchor's avm, the Solana/Anza installer). Node 20+ via nvm, pnpm via corepack.
```
**You verify:** every tool prints a version, `solana config get` shows devnet, your wallet has ≥ 2 devnet SOL.

---

## Prompt 1 — Scaffold the monorepo and Anchor program

```
Read CLAUDE.md. Scaffold the repo exactly as described in its Architecture section:

1. Initialise an Anchor workspace at the repo root with a program named `kolopot` (Anchor.toml at root, programs/kolopot, tests/). Use the latest stable Anchor and pin it. Set the provider cluster to devnet.
2. A pnpm workspace (root package.json + pnpm-workspace.yaml) and apps/web (Next.js + UI stack) ALREADY EXIST — don't recreate or overwrite them. If `anchor init` needs an empty folder, init in a temp folder and move Anchor.toml, programs/, tests/ and migrations/ into the root, merging the root package.json (keep existing scripts, add the Anchor test deps and an "anchor-test" script).
3. Create empty TypeScript packages `@kolopot/core` and `@kolopot/bot` with strict tsconfig, and a shared tsconfig.base.json.
4. Don't touch apps/web in this prompt.
5. Make sure .gitignore covers target/, node_modules, .env*, except .env.example, keypair json files, .anchor/, .next/, .vercel/.
6. Run `anchor build` to confirm the empty program compiles, and `anchor keys sync`.

Commit in small conventional commits (e.g. "chore: init anchor workspace", "chore: add pnpm workspace", "chore(core): scaffold package").
```
**You verify:** `anchor build` succeeds. `git log --oneline` shows several small commits.

---

## Prompt 2 — Write the Solana program

```
Read CLAUDE.md, section "Solana program design (v1)". Implement the kolopot Anchor program exactly as specified:

- Circle account with the listed fields and PDA seeds. Size it for max 20 members.
- Vault = associated token account of the USDC mint owned by the circle PDA.
- Instructions: create_circle, join_circle, contribute, payout, close_circle, with every rule in the table enforced by constraints or require! checks.
- Custom error enum with clear names (CircleNotOpen, CircleFull, AlreadyMember, NotMember, AlreadyPaidThisRound, RoundNotComplete, CircleNotCompleted, InvalidMemberCount, InvalidAmount, VaultNotEmpty, WrongRecipient).
- Anchor events: CircleCreated, MemberJoined, Contributed, PaidOut, CircleCompleted.
- payout is permissionless, but the recipient token account must belong to members[current_round] and the USDC mint — verify this.
- Use checked arithmetic everywhere.

Build after each instruction is added and commit each instruction separately (e.g. "feat(program): add create_circle"). Explain any design decision you had to make that isn't in CLAUDE.md.
```
**You verify:** `anchor build` passes. You can read each instruction and recognise the rules from the table.

---

## Prompt 3 — Program tests (the gate)

```
Read CLAUDE.md. Write Anchor TypeScript tests in tests/ for the kolopot program, running on the local validator (anchor test). In the test setup, create a fake USDC mint with 6 decimals and fund 3 member wallets.

Cover:
1. Happy path: create a 3-member circle of 10 USDC, all 3 join (status becomes Active), full rotation of 3 rounds: each round everyone contributes, payout goes to the correct member in join order with exactly 30 USDC, final status Completed, then close_circle succeeds.
2. join_circle fails when full, when already a member, when status is not Open.
3. contribute fails for a non-member and on double payment in the same round.
4. payout fails when not everyone has paid, and when the recipient account is wrong.
5. close_circle fails before Completed.
6. Balances: assert exact token balances of vault and members after every payout.

Run `anchor test` until everything passes. Fix bugs in the program if tests expose them (commit fixes separately as fix(program): ...). Then deploy to devnet with `anchor deploy --provider.cluster devnet`, and write the program ID into README and .env.example.
```
**You verify:** all tests green. The program shows up on Solana Explorer (devnet) under its program ID.

---

## Prompt 4 — Core package: chain reads + transaction builders

```
Read CLAUDE.md. Build packages/core (TypeScript, no Telegram imports). Use the IDL from target/idl and @coral-xyz/anchor.

Modules:
- config.ts: Zod-validated env (RPC URL, program ID, USDC mint, CoinGecko base URL + header name + key, Supabase URL + service key). Server-only.
- circles.ts:
  - getCircle(circlePubkey) → a typed, display-ready object: members, paid status per member for the current round, who it's waiting on, current round, next recipient, pot size (base units), status.
  - findCirclePda(admin, circleId)
  - buildCreateCircleTx, buildJoinTx, buildContributeTx, buildPayoutTx → return unsigned VersionedTransaction or Transaction with a recent blockhash, fee payer = the user. Create the member's USDC ATA in the same tx if missing.
- format.ts: base units ↔ USDC display, NGN formatting per CLAUDE.md.

Add unit tests (vitest) for format.ts and an integration script (scripts/smoke.ts) that reads a real devnet circle by pubkey and prints getCircle output. Commit per module.
```
**You verify:** `pnpm --filter @kolopot/core test` passes. The smoke script prints a circle you created on devnet.

---

## Prompt 5 — CoinGecko rates module

```
Read CLAUDE.md, section "CoinGecko facts". In packages/core build rates.ts:

- getLiveRates(): USDC→NGN, USDC→USD, SOL→NGN, SOL→USD with last_updated_at, via /simple/price. Cache 60 seconds.
- getUsdcNgnHistory({ from, to } | { days }): uses market_chart or market_chart/range. Returns [{ date, ngnPerUsdc }]. Cache 24h.
- All calls go through one fetch wrapper: configurable base URL + header name, timeout, retries with backoff on 429/5xx, and a simple in-process rate limiter well under 500 req/min.
- Cache in Supabase table rate_cache (key, payload jsonb, fetched_at) when Supabase is configured, otherwise in memory.
- Every return value includes { source: 'CoinGecko', fetchedAt } so the UI can show attribution and time.
- P2P: getLatestP2pRate() reads the manually-entered p2p_rates table (source, buy, sell, observed_at). Return null if none. Never fetch P2P from anywhere and never invent a value.

Write a script scripts/check-coingecko.ts that prints: live rates, the first and last point for days=365, days=max (or range 2023-01-01 → today), so I can compare with the numbers in CLAUDE.md. Commit.
```
**You verify:** run the check script with your real key. First/last 365-day prices are close to ₦1,447.92 and ₦1,357.10. No key in any committed file.

---

## Prompt 6 — Supabase schema + wallet linking

```
Read CLAUDE.md. Create supabase/migrations/0001_init.sql with tables:
- users (telegram_user_id bigint pk, telegram_username text, wallet text unique, linked_at timestamptz)
- link_nonces (nonce text pk, telegram_user_id bigint, expires_at timestamptz, used_at timestamptz)
- circles (circle_pubkey text pk, telegram_chat_id bigint, name text, created_by bigint, created_at timestamptz)
- rate_cache (key text pk, payload jsonb, fetched_at timestamptz)
- p2p_rates (id bigserial pk, source text not null, buy numeric, sell numeric, observed_at timestamptz not null, entered_by text)
Enable RLS on all tables with no public policies — only the service role key (server) can access them.

In packages/core build linking.ts:
- createLinkNonce(telegramUserId) → nonce valid 10 minutes, single use.
- linkMessage(nonce) → exact message the wallet signs, e.g. "Kolopot: link this wallet to Telegram. Nonce: <nonce>". No other personal data in it.
- verifyAndLink({ nonce, wallet, signature }) → verify the ed25519 signature (tweetnacl + bs58), check nonce unused and unexpired, store the user↔wallet link, mark nonce used.

Unit test verifyAndLink with a generated keypair, including expired and reused nonces. Tell me exactly how to apply the migration in the Supabase dashboard. Commit.
```
**You verify:** migration applied in Supabase. Tests pass.

---

## Prompt 7 — Telegram bot

```
Read CLAUDE.md. Build packages/bot with grammY. It exports a function createBot(core) and never touches Solana or Supabase directly — only through @kolopot/core.

Commands:
- /start (DM) — welcome + "Link your wallet" button (web link with a fresh nonce: <WEB_URL>/link?nonce=...).
- /newcircle <name> <amount_usdc> <members> <weekly|monthly> (group only, sender must have linked wallet) — replies with a button to <WEB_URL>/create?... where the admin signs create_circle. After confirmation, the web app stores chat↔circle mapping.
- /join (group) — DM the user a join link (<WEB_URL>/c/<circle>/join). If they haven't linked a wallet, send the link-wallet step first.
- /pay (group or DM) — link to <WEB_URL>/c/<circle>/pay, message shows amount in USDC and ₦ with "rate as of <time> · Data: CoinGecko".
- /status (group) — round X of N, paid ✅ / waiting ⏳ per member (Telegram usernames where linked), next recipient, pot in USDC and ₦, link to dashboard.
- /help.

Also export notifier functions the web app can call: notifyContribution, notifyPayout, notifyRoundComplete, notifyReminder.

Messages: short, plain English, friendly, no crypto jargon ("pot", "round", "your turn"). Handle errors with a polite message. Write unit tests for message formatting. Commit per command.
```
**You verify:** tests pass. (It goes live in Prompt 8.)

---

## Prompt 8 — Next.js app: webhook, link, create, join, pay

```
Read CLAUDE.md and apps/web/AGENTS.md. apps/web already exists (Next.js 16, Tailwind v4, shadcn/ui, Sonner, Lucide). Build on it — mobile-first. Server code uses @kolopot/core and @kolopot/bot. Use the existing shadcn components and toast.promise for every transaction.

API routes:
- POST /api/telegram — grammY webhook handler, verified with Telegram's secret_token header.
- GET/POST /api/pay/[circle] — Solana Pay transaction request: GET returns label + icon, POST {account} returns the base64 contribute transaction for that wallet.
- POST /api/link — verifyAndLink.
- POST /api/circles/confirm — after a create_circle tx confirms, verify it on-chain, then store the chat↔circle mapping and notify the group.
- POST /api/tx/confirmed — after contribute/payout confirms, verify on-chain and trigger the right bot notification. Never trust client-sent amounts; re-read the chain.

Pages (functional first, plain styling for now — the design pass is Prompt 10):
- /link?nonce= — connect wallet (wallet-adapter: Phantom, Solflare), sign message, success state "Go back to Telegram".
- /create — params from the query string, admin reviews and signs.
- /c/[circle]/join — join and sign.
- /c/[circle]/pay — shows round, amount in USDC + ₦, Pay button (wallet adapter) and a Solana Pay QR / deep link. After a confirmed contribution, if everyone has paid, offer "Release the pot" which sends payout (anyone can).

Add a script to set the Telegram webhook (setWebhook with secret_token). Give me the exact steps to run locally with a tunnel for testing. Commit per route/page.
```
**You verify:** in your test group with 3 accounts, you can link, create, join, pay and release the pot on devnet, and the group gets notified at each step.

---

## Prompt 9 — Circle dashboard

```
Read CLAUDE.md. Build /c/[circle] — the public circle dashboard (read-only, no wallet needed):
- Header: circle name, status, round X of N, pot size in USDC and ₦.
- Members list in payout order: avatar/initials, Telegram name if linked, paid ✅ / waiting ⏳ for this round, "Received ✔" for past recipients, "Next" badge.
- Timeline of on-chain events (from the program's transaction history or events), each linking to Solana Explorer (devnet).
- Rate line: "₦ at <rate> as of <time> · Data provided by CoinGecko".
Server-render it so the page is fast on mobile. Commit.
```
**You verify:** the dashboard matches what `/status` says in Telegram.

---

## Prompt 10 — UI design pass (use your references)

Before running this: (1) put your UI references (screenshots or links) in `docs/ui-references/`, (2) run the UI UX Pro Max prompt below and apply the palette you like to `apps/web/src/app/globals.css`, (3) fill in the brackets in the design-pass prompt.

UI UX Pro Max prompt (run first, on its own):
```
/ui-ux-pro-max Recommend a design system for Kolopot: a mobile-first fintech web app for Ajo savings circles used by market traders in Lagos, opened from Telegram on Android phones. Feel: warm, trustworthy, calm — not a crypto dashboard. Stack: Next.js + Tailwind v4 + shadcn/ui. Give me: colour palette (as OKLCH values for the globals.css tokens: primary, accent, success, warning, muted, background), font pairing, radius, spacing, and 5 UX rules for payment screens. Don't edit any files yet.
```

Design-pass prompt:

```
Read CLAUDE.md. Do a design pass on every page in apps/web using the references in docs/ui-references/ and the tokens already in globals.css:
[DESCRIBE WHAT YOU LIKE: e.g. "the colour palette and card style from ref-1.png, the big-number balance header from ref-2.png, the member list from ref-3"]

Brand: name "Kolopot". Feel: warm, trustworthy, fintech — not a crypto dashboard. Big numbers, few words, clear "paid / waiting / your turn" states, generous tap targets, works at 360px wide. 
Tokens live in apps/web/src/app/globals.css (Tailwind v4 has no tailwind.config). Adjust tokens first, then restyle pages one by one: /link, /c/[circle]/pay, /c/[circle], /create, /c/[circle]/join, then a simple landing page at /.
Keep all CoinGecko attribution visible. Don't change any logic. Commit per page (style(web): ...).
```
**You verify:** open each page on your phone. The pay page is clear to someone who has never used crypto.

---

## Prompt 11 — Value card + shareable status image

```
Read CLAUDE.md, "CoinGecko facts" — especially the naira-strengthened finding and the P2P rules.

1. /c/[circle]/value — "Your pot in dollars and naira":
   - Line chart of ₦ per USDC from CoinGecko history with window toggles: 3M, 1Y, 3Y (or since a start date).
   - For this circle: total contributed so far shown in USDC, and its ₦ value at contribution time vs today, computed from real history. Show the result honestly whether it's up or down.
   - Official rate line (CoinGecko). If a p2p_rates row exists, show it as a separate labelled line: "P2P: ₦X buy / ₦Y sell — source, observed <time>". If none, show nothing for P2P.
   - Plain-language one-liner that describes what the data shows, generated from the numbers (no hardcoded claims).
   - Attribution: "Data provided by CoinGecko".
2. /api/og/status/[circle] — a PNG status card (next/og) the admin can save and paste into WhatsApp: circle name, round, paid/waiting avatars, pot in USDC + ₦, rate time, CoinGecko attribution, Kolopot mark.
3. Bot command /card (group) — sends that image to the chat.
Commit per feature.
```
**You verify:** switch windows on the chart and check the numbers against the check-coingecko script. The image looks good pasted into WhatsApp.

---

## Prompt 12 — Reminders

```
Read CLAUDE.md. Build GET /api/cron/reminders (protected by a CRON_SECRET header): for every active circle, if the round has been open longer than half of period_seconds and someone hasn't paid, post one friendly reminder in the group naming who it's waiting on, at most once per circle per day (store last_reminded_at in Supabase).
Schedule it with a GitHub Actions workflow (.github/workflows/reminders.yml) every 6 hours using repository secrets — not Vercel cron. Commit.
```
**You verify:** trigger the workflow manually from GitHub and see the reminder in your test group.

---

## Prompt 13 — Deploy

```
Read CLAUDE.md. Prepare and walk me through deploying apps/web to Vercel (free plan) from this monorepo:
- Correct root directory / build settings for pnpm workspaces.
- Full list of env vars to set in Vercel (server vs NEXT_PUBLIC_), matching .env.example exactly.
- After deploy: set the Telegram webhook to the production URL, update the GitHub Actions secret for the reminders URL.
- A post-deploy checklist I run on my phone: link → create → join ×3 → pay ×3 → release pot → dashboard → value card → /card.
Update README "Live links". Commit.
```
**You verify:** the full checklist works on production using only your phone.

---

## Prompt 14 — Hardening + secret scan

```
Read CLAUDE.md. Do a pre-submission review:
1. Secret scan: run gitleaks (or trufflehog) over the full git history. Confirm no keys, keypairs or .env files were ever committed. If something was, tell me immediately — don't just delete it in a new commit; the key must be rotated.
2. Check the browser bundle contains no server env vars.
3. Review every API route: input validation, re-reading chain state instead of trusting the client, webhook secret check, cron secret check.
4. Review the program once more for missing signer/owner/mint checks.
5. Make sure every screen with CoinGecko data shows attribution.
6. Run all tests and builds from a clean clone following only the README. Fix anything that doesn't work.
List findings first, then fix them in separate commits.
```
**You verify:** gitleaks clean; a fresh clone builds from the README alone.

---

## Prompt 15 — README + docs (submission-ready)

```
Read CLAUDE.md and the whole repo. Rewrite README.md to be submission-ready, in this order:
1. One-line pitch + live links (web app, Telegram bot @handle, devnet program ID with Explorer link, demo video).
2. The problem (Ajo/Esusu: trust and collectors who disappear) in 3–4 sentences.
3. How it works — a short flow from the group chat to payout, with an architecture diagram (mermaid).
4. "How CoinGecko API is used" — table: endpoint → what it powers → caching.
5. "How Solana is used" — program instructions table, PDA/vault design, Solana Pay, wallets.
6. "Why Telegram first" — the WhatsApp Groups API limits and the planned DM-based WhatsApp path.
7. Honest data — the official vs P2P rates, and the naira-strengthened finding and why we show the real curve.
8. Screenshots/GIFs (2–4) — leave image placeholders in docs/media/ that I'll fill.
9. Setup — step by step from clone to running locally, matching .env.example.
10. Tests, repo structure, roadmap (WhatsApp adapter, penalties/collateral, mainnet), built from 1 Dec 2026 statement, license.
Keep it scannable. Commit as docs(readme).
```

---

## Prompt 16 — Demo script

```
Read the README. Write docs/DEMO.md: a 3-minute demo script with timestamps, what's on screen, and what I say. Story: a market traders' Ajo group in Lagos. Beats: the trust problem (15s) → bot in the group creating a circle → three members joining → paying from a phone → pot released and the group notified → dashboard with on-chain proof → value card (honest ₦ vs USDC) → WhatsApp status image → close on "no collector can run off with the pot". Include a recording checklist (devnet wallets funded, test group ready, screen size, what to hide).
```

---

## Fix prompt (use any time)

```
Read CLAUDE.md. Something is broken:
- What I did: [steps]
- What I expected: [ ]
- What happened: [paste the full error / screenshot description]
Find the root cause before changing code. Explain it in 2–3 sentences, then make the smallest fix, run the relevant test, and commit it as fix(<scope>): ...
```

## End-of-session prompt

```
Summarise what we finished this session, what's half-done, and the exact next step. Append it to docs/PROGRESS.md with today's date and commit as docs: update progress log.
```
