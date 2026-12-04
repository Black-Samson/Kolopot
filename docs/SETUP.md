# Setup — accounts and tools to get before Prompt 0

Do these once. Keep every key in a password manager or your local `.env` only.

## 1. WSL2 (Windows)
In PowerShell as admin: `wsl --install -d Ubuntu`, restart, open "Ubuntu". Keep this repo **inside** the WSL filesystem (e.g. `~/code/kolopot`), not under `/mnt/c/...` — builds are much faster and file watching works.

## 2. GitHub repo
```bash
cd ~/code/kolopot
git init -b main          # skip if you unzipped the repo that already has history
git remote add origin https://github.com/Black-Samson/kolopot.git
git push -u origin main
```
Create the empty `kolopot` repo on GitHub first (no README/licence, so there's nothing to merge). Make it **public** before submitting.

## 3. Claude Code
Install it inside WSL and run `claude` from the repo root. It reads `CLAUDE.md` automatically. Then follow `docs/PROMPTS.md`.

Optional but useful — CoinGecko tools for Claude Code:
```bash
npx skills add coingecko/skills -g -y
claude mcp add --transport http coingecko https://mcp.pro-api.coingecko.com/mcp
claude mcp add --transport http coingecko-docs https://docs.coingecko.com/mcp
```

## 4. CoinGecko key
Analyst key from the hackathon form (claim deadline **12 Dec, 23:59 UTC**). It's a Pro key — test it with:
```bash
curl -s "https://pro-api.coingecko.com/api/v3/coins/usd-coin/market_chart?vs_currency=ngn&days=365&interval=daily" \
  -H "x-cg-pro-api-key: YOUR_KEY" | head -c 500
```
Until it arrives, set `COINGECKO_BASE_URL=https://api.coingecko.com/api/v3` and leave the key empty (public endpoint, low rate limits).

## 5. Telegram bot
1. Message @BotFather → `/newbot` → name "Kolopot", username e.g. `kolopot_ajo_bot`. Save the token.
2. `/setprivacy` → choose the bot → **Disable** (so it can see commands in groups).
3. `/setcommands` → paste:
```
start - Link your wallet
newcircle - Start a savings circle in this group
join - Join this group's circle
pay - Pay this round
status - Who has paid and whose turn it is
card - Status image to share
help - How Kolopot works
```
4. Create a test group with 3 of your Telegram accounts (or friends) and add the bot. **Day-1 test:** send `/help` in the group once Prompt 8 is live.

## 6. Devnet wallets and USDC
- Install Phantom (mobile + browser), switch to **Devnet** in settings. Create 3–4 accounts for test members.
- Devnet SOL: `solana airdrop 2 <ADDRESS> --url devnet` (or faucet.solana.com).
- Test USDC: run `pnpm --filter @kolopot/core faucet:setup` once, then use **Get 100 test USDC** in the app or `/faucet` in Telegram (devnet only; new circles use this test mint). Circle's real devnet USDC (faucet.circle.com) is not needed.
- Local testing through a tunnel (phone + Telegram): see `docs/LOCAL-TESTING.md`.

## 7. Supabase
supabase.com → new project (free) → Project Settings → API: copy the URL and `service_role` key into `.env`. Run the migration from Prompt 6 in the SQL editor.

## 8. Vercel
vercel.com → sign in with GitHub. You'll import the repo in Prompt 13.

## 9. X (build in public)
Post progress and tag @coingecko_api and @superteam.
