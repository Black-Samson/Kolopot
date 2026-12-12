-- Kolopot migration 0004: circles created on the website (no Telegram group needed),
-- savings goals, private circles, and a per-IP limit for the web faucet.
-- Same security model as 0001: RLS on, no policies, public roles revoked, server role only.
-- Money state still comes only from the Solana program; these are labels and settings.
-- Safe to re-run.

begin;

-- One row per circle created on the website (Telegram circles may have one too, later).
-- `circles` (chat <-> circle) is unchanged: a web circle gets a row there only when an admin
-- attaches it to a group with /attach.
create table if not exists public.circle_profiles (
  circle_pubkey    text primary key,
  admin_wallet     text not null,
  name             text not null check (char_length(name) between 1 and 64),
  goal_label       text check (goal_label is null or char_length(goal_label) between 1 and 80),
  goal_category    text check (goal_category is null or goal_category in ('rent', 'school_fees', 'business', 'wedding', 'other')),
  goal_target_date date,
  is_private       boolean not null default false,
  created_via      text not null default 'web' check (created_via in ('web', 'telegram')),
  created_at       timestamptz not null default now()
);
create index if not exists circle_profiles_admin_wallet_idx on public.circle_profiles (admin_wallet);
create index if not exists circle_profiles_created_at_idx on public.circle_profiles (created_at desc);

-- Web faucet: wallets not linked to Telegram may claim at most once per IP per cooldown.
-- Only a salted hash of the IP is stored, never the IP itself.
create table if not exists public.faucet_ip_claims (
  ip_hash    text primary key,
  claimed_at timestamptz not null
);

alter table public.circle_profiles  enable row level security;
alter table public.faucet_ip_claims enable row level security;

revoke all on table public.circle_profiles, public.faucet_ip_claims from anon, authenticated;
grant all on table public.circle_profiles, public.faucet_ip_claims to service_role;

-- Atomic per-IP claim, same shape as kolopot_claim_faucet.
create or replace function public.kolopot_claim_faucet_ip(p_ip_hash text, p_cooldown_seconds integer)
returns boolean
language sql
volatile
security invoker
set search_path = ''
as $$
  with claimed as (
    insert into public.faucet_ip_claims as f (ip_hash, claimed_at)
    values (p_ip_hash, now())
    on conflict (ip_hash) do update
      set claimed_at = excluded.claimed_at
      where f.claimed_at <= now() - make_interval(secs => p_cooldown_seconds)
    returning 1
  )
  select exists (select 1 from claimed);
$$;

revoke all on function public.kolopot_claim_faucet_ip(text, integer) from public, anon, authenticated;
grant execute on function public.kolopot_claim_faucet_ip(text, integer) to service_role;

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
    and c.relname in ('users', 'link_nonces', 'circles', 'rate_cache', 'p2p_rates', 'processed_txs',
                      'faucet_claims', 'circle_profiles', 'faucet_ip_claims')
  order by c.relname;
$$;

commit;
