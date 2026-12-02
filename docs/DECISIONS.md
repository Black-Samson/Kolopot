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
