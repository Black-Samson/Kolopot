# Final test script: web-only and Telegram, PC and iPhone

Everything runs on **Solana devnet** with test tokens. Site: https://kolopot.vercel.app

## 0. Before you start (once)
- [ ] Migration `0004_web_circles.sql` applied in Supabase (project URL contains `bbehdcityjzhenmcehre`), and `pnpm --filter @kolopot/core check-supabase` shows ✓ for all 9 tables.
- [ ] (For cNGN) `NEXT_PUBLIC_TEST_CNGN_MINT` set in Vercel Production, then redeployed.
- [ ] Telegram menu refreshed: `pnpm --filter @kolopot/bot set-webhook` (adds `/attach`).
- [ ] Automated check: `pnpm --filter @kolopot/core e2e:web -- https://kolopot.vercel.app` ends with "All good. Circle: …".
- [ ] **PC:** Chrome with Phantom (or Solflare), set to Devnet. A second wallet account in the same extension.
- [ ] **iPhone:** Phantom app, Settings → Developer Settings → Testnet Mode → Solana Devnet. Open links **inside Phantom's browser** (the globe tab) for wallet actions.

## A. Web only, no Telegram (PC wallet = admin, iPhone wallet = member)
1. **PC:** open the site. Check "Start on the web" and "Open the bot" sit side by side, and the FAQ has the new questions (start on the website, private circle, cNGN).
2. **PC:** tap **Start on the web** → connect Phantom → **Get test money**. Phantom asks you to *sign a message* (no fee). Expect a toast: test USDC (and test cNGN, if set up), plus a little SOL if the wallet was empty. Tap it again: it's refused with the time you can claim again.
3. **PC:** fill in the form: name, **Save in dollars (USDC)**, ₦ amount, 2 members, weekly. Add a goal: label "Rent", category Rent, a target date. Tick **Private circle**. Tap **Create**, approve in Phantom. Expect a `toast.promise` (pending → success), then the invite card: link, QR code, WhatsApp / Telegram / X buttons, copy.
4. **iPhone:** scan the QR (or open the WhatsApp link) in Phantom's browser. As a non-member you should see **"Member 1" / "Organiser"**, no names or wallets, and the honest notice "payments are still public on Solana".
5. **iPhone:** **Get test money** → **Join** → approve. The seat dots update. Then the PC wallet's second account joins the same way (or swap PC accounts). When the last seat fills, the circle is **Active**.
6. **iPhone (member):** tap **I'm a member: show details** on the private notice → sign → names and wallets appear.
7. **Both:** **Pay my share** → approve. The toast confirms, the dashboard ticks "Paid", and the goal progress bar moves.
8. **Anyone:** **Release the pot** → approve. Round 1 pays out and round 2 starts. The **On-time record** shows "On time in 1 of 1 round" for each member.
9. **PC:** open **My circles** (`/me`) with the admin wallet: the circle is listed with "You started it" and a status badge (Running / Pay now / Your turn). With the member wallet it shows too.
10. **Currency picker:** switch ₦ → £ → R. Amounts change, the choice survives a reload, and USDC amounts never change. On `/start`, the "Each person pays" toggle reads "£ GBP | USDC"; £0.20 is refused ("at least 0.50 USDC… about £0.39"), £10 shows the USDC amount, the £ rate, its time and CoinGecko.
10b. **Theme:** top bar (PC) or ☰ menu (phone): System / Light / Dark. The choice survives a reload with no white flash; System follows the phone's setting.
10c. **Layout:** at full width the dashboard shows the pot on the left and turn order / history on the right; on the phone everything is one column with no sideways scrolling.
11. **Tap an amount** (the big ₦ pot): a popover shows "₦X = Y USDC × ₦Z per USDC", the rate time, the `/simple/price` endpoint and fetch time, and the CoinGecko link.
12. **Where this data comes from** (bottom of the dashboard): every CoinGecko call with params, fetch time and a 12-character response hash.
13. **Value page:** chart windows 3M / 1Y / 3Y / All; **Peg check on Solana** (cNGN vs ₦1, DEX prices, labelled mainnet) and **cNGN liquidity on Solana** (pool list + total). Every card has "Data provided by CoinGecko".

## B. Naira circle (cNGN), web only (skip if the cNGN mint isn't set up)
1. **PC:** `/start` → **Save in naira (cNGN)** → whole naira amount (₦100 or more) → create.
2. Amounts show as ₦ face value ("₦5,000 in cNGN"). Tapping one explains "1 cNGN = ₦1 face value" and points to the peg check.
3. Join and pay from the iPhone as in A5 and A7.
4. cNGN circles are web-only: `/attach` refuses them with a clear message.

## C. Telegram (iPhone Telegram + PC Telegram Desktop)
1. Add **@Kolopot_bot** to a test group. Send `/help`: check the `/attach` line, the `/faucet` line mentioning cNGN, and "No Telegram? … website".
2. In a private chat: `/start` → link Phantom (sign a message). Then `/faucet`: the reply lists the test USDC (and cNGN).
3. **Attach a web circle:** create a new (not yet full) circle on the web with the *same* wallet you linked. In the group: `/attach <circle link>`. Expect "attached". Check the refusals too: someone else's circle → "Only the person who started this circle…"; a group that already has a circle running → "This group already has a circle running"; a cNGN circle → "doesn't save in USDC… still works on the website".
4. In the group: `/join` from a second account, `/pay` (QR + button), `/status`, `/card`. Each payment is announced in the group and the pot release is posted.
5. Classic path still works: `/newcircle Test 2 2 weekly` in another group → join → pay → release.

## D. Size and devices
- [ ] iPhone Safari (not Phantom) for read-only pages: home, dashboard, value, `/me` prompt to connect.
- [ ] PC at a full-width window and at 390 px (DevTools device mode): no horizontal scroll, buttons ≥ 44 px tall, popover and drawer fit the screen.

## E. Honesty checks
- [ ] No "USDC beat the naira" wording anywhere; the 1Y summary says the naira strengthened.
- [ ] With CoinGecko unreachable, amounts say "unavailable", never a number.
- [ ] No P2P rate is shown (none has been entered).
