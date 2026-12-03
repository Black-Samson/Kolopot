-- Kolopot migration 0002: processed transactions + devnet test-USDC faucet claims.
-- Same security model as 0001: RLS on, no policies, public roles revoked, server role only.
-- Safe to re-run.

begin;

-- Transactions the web app has already verified on-chain and announced in the group chat.
-- Stops the same payment being announced twice (e.g. the pay page and the Solana Pay QR
-- watcher both report it).
create table if not exists public.processed_txs (
  signature    text primary key,
  processed_at timestamptz not null default now()
);

-- Devnet faucet: one claim per wallet per cooldown (24 h, set by the caller).
create table if not exists public.faucet_claims (
  wallet     text primary key,
  claimed_at timestamptz not null
);

alter table public.processed_txs enable row level security;
alter table public.faucet_claims enable row level security;

revoke all on table public.processed_txs, public.faucet_claims from anon, authenticated;
grant all on table public.processed_txs, public.faucet_claims to service_role;

-- Atomically claim the faucet for a wallet. Returns true if the claim was recorded (no claim
-- yet, or the last one is older than the cooldown), false otherwise. One statement, so two
-- requests at the same moment can't both get tokens.
create or replace function public.kolopot_claim_faucet(p_wallet text, p_cooldown_seconds integer)
returns boolean
language sql
volatile
security invoker
set search_path = ''
as $$
  with claimed as (
    insert into public.faucet_claims as f (wallet, claimed_at)
    values (p_wallet, now())
    on conflict (wallet) do update
      set claimed_at = excluded.claimed_at
      where f.claimed_at <= now() - make_interval(secs => p_cooldown_seconds)
    returning 1
  )
  select exists (select 1 from claimed);
$$;

revoke all on function public.kolopot_claim_faucet(text, integer) from public, anon, authenticated;
grant execute on function public.kolopot_claim_faucet(text, integer) to service_role;

-- Let check-supabase report on the new tables too.
create or replace function public.kolopot_rls_status()
returns table (table_name text, rls_enabled boolean, policy_count integer)
language sql
stable
security invoker
set search_path = ''
as $$
  select c.relname::text,
         c.relrowsecurity,
         (select count(*)::integer from pg_catalog.pg_policy p where p.polrelid = c.oid)
  from pg_catalog.pg_class c
  join pg_catalog.pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public'
    and c.relkind = 'r'
    and c.relname in ('users', 'link_nonces', 'circles', 'rate_cache', 'p2p_rates', 'processed_txs', 'faucet_claims')
  order by c.relname;
$$;

commit;
