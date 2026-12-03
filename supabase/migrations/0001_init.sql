-- Kolopot initial schema.
-- Supabase only stores mappings, nonces and caches. Money state (who paid, pot, rounds)
-- always comes from the Solana program, never from these tables.
--
-- Security model: RLS is ON for every table and there are NO policies, so the public
-- (anon / authenticated) keys can read or write nothing. Only the server, using the
-- secret / service-role key (which bypasses RLS), can touch these tables.
--
-- Safe to re-run: every statement is idempotent, and it all runs in one transaction.

begin;

-- Telegram user <-> Solana wallet. One wallet can belong to only one Telegram user.
create table if not exists public.users (
  telegram_user_id  bigint primary key,
  telegram_username text,
  wallet            text unique,
  linked_at         timestamptz
);

-- Single-use nonces for wallet linking (valid 10 minutes, enforced in packages/core).
create table if not exists public.link_nonces (
  nonce            text primary key,
  telegram_user_id bigint not null,
  expires_at       timestamptz not null,
  used_at          timestamptz
);
create index if not exists link_nonces_expires_at_idx on public.link_nonces (expires_at);

-- Telegram chat <-> on-chain circle account.
create table if not exists public.circles (
  circle_pubkey    text primary key,
  telegram_chat_id bigint not null,
  name             text,
  created_by       bigint,
  created_at       timestamptz not null default now()
);
create index if not exists circles_telegram_chat_id_idx on public.circles (telegram_chat_id);

-- CoinGecko response cache.
create table if not exists public.rate_cache (
  key        text primary key,
  payload    jsonb not null,
  fetched_at timestamptz not null
);

-- Manually entered P2P (street) rates, ₦ per USDC. Never fetched automatically.
create table if not exists public.p2p_rates (
  id          bigserial primary key,
  source      text not null,
  buy         numeric check (buy is null or buy > 0),
  sell        numeric check (sell is null or sell > 0),
  observed_at timestamptz not null,
  entered_by  text
);
create index if not exists p2p_rates_observed_at_idx on public.p2p_rates (observed_at desc);

-- Row Level Security on, no policies: public keys get nothing.
alter table public.users       enable row level security;
alter table public.link_nonces enable row level security;
alter table public.circles     enable row level security;
alter table public.rate_cache  enable row level security;
alter table public.p2p_rates   enable row level security;

-- Belt and braces: remove the default table grants for the public roles too.
revoke all on table public.users, public.link_nonces, public.circles, public.rate_cache, public.p2p_rates
  from anon, authenticated;
revoke all on sequence public.p2p_rates_id_seq from anon, authenticated;

-- Make sure the server role can use them (some projects don't grant this by default).
grant all on table public.users, public.link_nonces, public.circles, public.rate_cache, public.p2p_rates
  to service_role;
grant usage, select on sequence public.p2p_rates_id_seq to service_role;

-- Read-only health check used by `pnpm --filter @kolopot/core check-supabase`:
-- reports, for each Kolopot table, whether RLS is on and how many policies it has.
-- Only reads Postgres's own catalog (no user data). Only the server role may call it.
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
    and c.relname in ('users', 'link_nonces', 'circles', 'rate_cache', 'p2p_rates')
  order by c.relname;
$$;
revoke all on function public.kolopot_rls_status() from public, anon, authenticated;
grant execute on function public.kolopot_rls_status() to service_role;

commit;
