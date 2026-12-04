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
5. **Phantom:** Settings → Developer Settings → turn on **Testnet Mode** and pick **Solana Devnet**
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

When you're done testing locally and the site is deployed: `pnpm --filter @kolopot/bot set-webhook`
points the bot back at `NEXT_PUBLIC_WEB_URL`.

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
4. **Create the circle (account A, in the group):** `/newcircle Test 5 2 weekly` → tap **Create the
   circle** → Connect (Account 1) → **Create the circle** → approve. The group gets "🆕 Test is ready!".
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

## The same pay flow on iPhone (Phantom's in-app browser)

1. In Telegram on the iPhone, tap **Pay my share** in the group (or send `/pay`). The page opens
   in Telegram's browser, which has no wallet, so it shows **Open in Phantom**.
2. Tap **Open in Phantom**. Phantom opens the same page in its own browser and the
   **Connect Phantom** button appears. Tap it, approve.
3. Tap **Pay my share** → approve in Phantom → "Paid!" and the group is told.
4. **Release the pot** works the same way once everyone has paid.

Alternative from a PC screen: open the pay page on the PC, expand **Pay from another device
(Solana Pay)** and scan the QR code with the Phantom app (scan button on its home screen). The page
notices the payment by itself and the group is told.

## If something goes wrong

- "Nothing is answering on http://localhost:3000": start tab 1 first.
- The bot doesn't answer in the group: `pnpm --filter @kolopot/bot set-webhook --info` shows the
  webhook URL and Telegram's last error.
- Phantom says the transaction may fail, or shows no USDC: check Testnet Mode → Solana Devnet.
- "Not enough funds": tap **Get 100 test USDC**.
