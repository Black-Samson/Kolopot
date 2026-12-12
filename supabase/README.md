# supabase

SQL migrations. Supabase only stores mappings (Telegram ↔ wallet, chat ↔ circle), link nonces
and caches. Money state always comes from the Solana program.

| Table | What it holds |
|---|---|
| `users` | Telegram user id ↔ linked wallet (a wallet belongs to one user only) |
| `link_nonces` | Single-use, 10-minute codes for wallet linking |
| `circles` | Telegram chat ↔ on-chain circle address, and when its group was last reminded |
| `rate_cache` | Cached CoinGecko responses, and decoded circle transactions (`tx_events:v1:<signature>`) |
| `p2p_rates` | Manually entered P2P rates, each with `source` and `observed_at` |
| `processed_txs` | Transactions already verified and announced in the group (no double announcements) |
| `faucet_claims` | Devnet test-USDC faucet: last claim per wallet (once per 24 h) |
| `circle_profiles` | Circles made on the website: name, admin wallet, optional savings goal, private flag |
| `faucet_ip_claims` | Web faucet for wallets not linked to Telegram: salted IP hash, once per 24 h |

**Security:** Row Level Security (RLS) is on for every table and there are no policies, so the
public (publishable / anon) key can read or write nothing. Only the server, using the secret key,
can use these tables. The migration also adds `kolopot_rls_status()`, a read-only function only
the server can call, so `check-supabase` can confirm RLS from code.

## Apply a migration (Supabase dashboard)

1. Open <https://supabase.com/dashboard> and click your project.
2. In the left sidebar, click **SQL Editor** (the `>_` icon).
3. Click **+ New query** (or the **+** next to the query tabs) to get an empty editor.
4. Open the migration file in your code editor, select everything, copy it, and paste it into
   the Supabase editor. Run them in order, one at a time: `0001_init.sql`, then
   `0002_tx_and_faucet.sql` (processed transactions, faucet claims and `kolopot_claim_faucet()`),
   then `0003_reminders.sql` (adds `circles.last_reminded_at` for the reminders job), then
   `0004_web_circles.sql` (web-created circles, savings goals, private circles, web faucet IP limit).
5. Click **Run** (bottom right), or press Ctrl+Enter.
   - You should see **"Success. No rows returned"**.
   - If Supabase shows a warning dialog about "destructive operations" (it flags `revoke`),
     confirm. The migration doesn't delete any data.
   - If you see an error, nothing was changed (it all runs in one transaction). Copy the
     error text and fix that before trying again.
6. Optional: click **Table Editor** in the sidebar. You should see the 9 tables, each with no
   "RLS disabled" / "Unrestricted" warning.
7. Check it from code:
   ```bash
   pnpm --filter @kolopot/core check-supabase
   ```
   Every line should have a ✓ and it ends with "All good".

Each migration is safe to run again: it uses `if not exists` / `create or replace`.

## Keys

Dashboard → **Project Settings** → **API Keys**. Put the **secret** key (`sb_secret_…`) in
`.env` as `SUPABASE_SERVICE_ROLE_KEY` (or `SUPABASE_SECRET_KEY`). The legacy `service_role`
JWT also works. Never use the publishable key on the server, and never put any Supabase key in
a `NEXT_PUBLIC_` variable.
