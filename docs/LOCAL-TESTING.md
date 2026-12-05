# Local testing: website + tunnel + Telegram, on PC and iPhone

Everything runs on your computer (WSL). A free Cloudflare quick tunnel gives it a public
`https://….trycloudflare.com` address, so Telegram and your phone can reach it. No account needed.

## One-time setup

1. **cloudflared** (a single program, no sign-up):
   ```bash
   mkdir -p ~/.local/bin
   curl -fsSL -o ~/.local/bin/cloudflared https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64
   chmod +x ~/.local/bin/cloudflared
   cloudflared --version
   ```
2. **Database:** apply `supabase/migrations/0002_tx_and_faucet.sql` in the Supabase SQL editor
   (same steps as 0001, see `supabase/README.md`). Then `pnpm --filter @kolopot/core check-supabase`
   should end with "All good".
3. **Test USDC faucet:** `pnpm --filter @kolopot/core faucet:setup`. It makes a new devnet-only
   faucet key + a 6-decimal test USDC mint, funds the key with 1 devnet SOL from your Solana CLI
   wallet, and writes `FAUCET_SECRET_KEY` and `NEXT_PUBLIC_TEST_USDC_MINT` into `.env` (the secret
   is never printed). Run it again later to top the faucet back up.
4. `.env` must have a real `TELEGRAM_WEBHOOK_SECRET` (not the placeholder). Generate one with
   `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"`.
5. **A separate dev bot** (so local testing never takes over the real bot on Vercel):
   in Telegram, open **@BotFather** → `/newbot` → name it e.g. "Kolopot Dev" → username e.g.
   `kolopot_dev_<something>_bot` → copy the token. Then `/setprivacy` → pick the dev bot → **Disable**
   (same as the main bot, so it sees commands in groups). Put the token in `.env` as
   `TELEGRAM_DEV_BOT_TOKEN=` and the username as `TELEGRAM_DEV_BOT_USERNAME=`. Make a small test
   group (e.g. "ajo-dev") and add the dev bot to it. Never set these two on Vercel.
   `pnpm dev:web` / `dev:tunnel` / `dev:bot` all use the dev bot. `dev:tunnel` and `dev:bot`
   refuse to start without it (there is no override), and also refuse if the token turns out to be
   @Kolopot_bot's. Without it, `dev:web` runs the pages with Telegram turned off.
6. **Phantom:** Settings → Developer Settings → turn on **Testnet Mode** and pick **Solana Devnet**
   (in the browser extension and in the iPhone app). Make two accounts (Account 1, Account 2).

## Start it (two terminal tabs, both in WSL, in the repo folder)

| Tab | Command | Leave it running? |
|---|---|---|
| 1 · website (and the bot: it runs inside the website as a webhook) | `pnpm dev:web` | yes |
| 2 · tunnel | `pnpm dev:tunnel` (after tab 1 says "Ready") | yes |

Tab 2 prints `✅ Ready` with your tunnel URL and points the bot's webhook at it. Every link the
bot sends now uses that URL. The URL changes each time you restart tab 2; nothing else needs
restarting. Ctrl+C in tab 2 closes the tunnel and removes the webhook.

(Optional third tab, only to test the bot without the website: `pnpm dev:bot` runs it with long
polling. Don't run it together with tab 2: long polling removes the webhook.)

The production bot keeps running on Vercel the whole time: these commands only ever touch the
dev bot. Test in your dev group with the dev bot, and in the real group with the real bot.

## Test script (PC with the Phantom extension)

You need: your Telegram group with the bot in it, and two Telegram accounts (A = you, the organiser,
and B = a second account or a friend). Each Telegram account links its own Phantom account.

1. **Link wallet A.** In a private chat with the bot (account A), send `/start` → tap **Link your
   wallet** → the page opens in your browser → **Connect Phantom** (Account 1) → **Sign to link this
   wallet** → approve in Phantom. You see "Your wallet is linked", and the bot DMs you a ✅.
2. **Get test USDC for A.** On that page tap **Get 100 test USDC** (or send `/faucet` to the bot).
   Empty wallets also get 0.05 devnet SOL for fees. Once per wallet per 24 hours.
3. **Link wallet B.** Same as step 1 with Telegram account B. In Phantom switch to Account 2 before
   connecting (if the page shows the old account, tap **Switch**). Then **Get 100 test USDC** again.
4. **Create the circle (account A, in the group):** send `/newcircle` → tap **Create a circle** →
   connect (Account 1) → fill in the form (name, amount in ₦, 2 people, weekly) → check the summary →
   **Create the circle** → approve. The group gets "🆕 … is ready!". (Shortcut: `/newcircle Test 5 2 weekly`.)
   If the group already has a circle you don't want, a group admin can send `/devdetach` first.
5. **Join with A:** on the success page tap **Take a seat myself** → approve. The group gets "took seat 1 of 2".
6. **Join with B:** account B sends `/join` in the group → the bot DMs a link (if it can't, tap
   **Get my join link** and press Start) → open it, connect Account 2 → **Take seat 2** → approve.
   The group gets "took seat 2 of 2" and "🚀 round 1 has started", with a **Pay my share** button.
7. **Both pay:** each account taps **Pay my share** (or `/pay`) → connect the right Phantom
   account → **Pay my share** → approve. After each one the group gets "✅ … paid round 1 (x of 2)".
   After the second: "🎉 Everyone has paid round 1… Release the pot".
8. **Release the pot:** tap **Release the pot** (anyone can) → approve. The group gets
   "💰 Round 1 is done: … received the pot of 10.00 USDC" and "Round 2 of 2 starts now".
   Optional: pay and release round 2 the same way; the circle then shows as finished.

## Paying on iPhone

`/pay` answers with **Pay with Phantom**, **Other ways to pay** and a QR code. Three ways to try
(see DECISIONS.md for what is and isn't documented about each on iOS):

- **A. Pay with Phantom (button in Telegram):** Phantom opens the pay page in its own browser →
  **Connect Phantom** the first time (later visits reconnect by themselves) → **Pay my share** → approve.
- **B. Other ways to pay → Pay with Phantom (on the page):** a Solana Pay link: Phantom should open
  with the payment ready, no connect step → approve. If nothing happens, use **Open in Phantom** under it.
- **C. QR code:** with Telegram open on a computer, scan the QR image with the iPhone camera or
  Phantom's scanner → approve.

In every case the group is told "✅ … paid", even if no Kolopot page is open.

## If something goes wrong

- "Nothing is answering on http://localhost:3000": start tab 1 first.
- The dev bot doesn't answer in the dev group: is tab 2 still running? Then check the dev bot
  is in that group with privacy mode disabled.
- The production bot doesn't answer: `pnpm --filter @kolopot/bot set-webhook --info` shows its
  webhook URL and Telegram's last error. It should be `https://kolopot.vercel.app/api/telegram`;
  `pnpm --filter @kolopot/bot set-webhook` puts it back (that's the only thing it will do to the
  production bot). The **Webhook guard** GitHub workflow also checks and repairs it every 2 hours.
- Phantom says the transaction may fail, or shows no USDC: check Testnet Mode → Solana Devnet.
- "Not enough funds": tap **Get 100 test USDC**.
