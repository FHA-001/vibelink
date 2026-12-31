-- ============================================
-- WEB PUSH SUBSCRIPTIONS (admin order alerts)
-- ============================================
-- One row per browser/device an admin (profiles.is_admin) turned
-- order alerts on from. Written and read only by API routes using
-- the service role (same pattern as orders/partners): RLS is on
-- with no policies and no anon/authenticated grants, so the table
-- is unreachable from the browser with the anon key.
-- Safe to run more than once. Run in the Supabase SQL Editor.
-- ============================================

begin;

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  -- Push service endpoint for this device; unique so re-subscribing
  -- the same browser upserts instead of piling up duplicates.
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now()
);

create index if not exists push_subscriptions_user_id_idx
  on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;

revoke all on public.push_subscriptions from anon, authenticated;

commit;
