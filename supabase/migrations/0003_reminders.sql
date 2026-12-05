-- Kolopot migration 0003: remember when each circle's group was last reminded, so the
-- reminders job posts at most once per circle per day. Safe to re-run.
-- (circles already has RLS on, no policies, and server-role-only grants from 0001.)

begin;

alter table public.circles add column if not exists last_reminded_at timestamptz;

commit;
