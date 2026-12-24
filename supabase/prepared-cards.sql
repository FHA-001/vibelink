-- ============================================
-- PREPARED CARDS: design NFC cards before the person has an account
-- ============================================
-- An admin can prepare a card for a username that nobody owns yet.
-- The QR/NFC link already points at /u/<username>. While the card is
-- "prepared" the username is reserved: only a signup with the matching
-- email (when one was given) can claim it, or an admin can release it.
-- When the person finishes their profile, claim_prepared_card() copies
-- the stored design into their card_designs row.
-- Safe to run more than once.
-- ============================================

create table if not exists public.prepared_cards (
  id uuid primary key default gen_random_uuid(),
  username text not null unique,
  full_name text not null,
  email text,
  note text,
  -- Same column names as public.card_designs so the claim is a straight copy
  design jsonb not null,
  status text not null default 'prepared'
    check (status in ('prepared', 'claimed', 'released')),
  claimed_by uuid references public.profiles(id) on delete set null,
  claimed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists prepared_cards_status_idx
  on public.prepared_cards (status);

alter table public.prepared_cards enable row level security;

-- No policies on purpose: only the admin API (service role) touches this table.
revoke all on public.prepared_cards from anon, authenticated;

-- --------------------------------------------
-- Username availability now also respects reservations
-- --------------------------------------------
create or replace function public.is_username_available(candidate_username text)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_email text := lower(coalesce(auth.email(), ''));
begin
  if exists (
    select 1 from public.profiles
    where username = candidate_username
  ) then
    return false;
  end if;

  -- A prepared card reserves the name. When it has an email, only that
  -- email can take it; without an email nobody can until an admin releases it.
  if exists (
    select 1 from public.prepared_cards pc
    where pc.username = lower(candidate_username)
      and pc.status = 'prepared'
      and (pc.email is null or pc.email = '' or lower(pc.email) <> v_email)
  ) then
    return false;
  end if;

  return true;
end;
$$;

revoke execute on function public.is_username_available(text) from public;
grant execute on function public.is_username_available(text) to anon;
grant execute on function public.is_username_available(text) to authenticated;

-- --------------------------------------------
-- Hard stop: a reserved username cannot be saved on a profile
-- unless the signup email matches the prepared card's email.
-- --------------------------------------------
create or replace function public.enforce_username_reservation()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_pc public.prepared_cards%rowtype;
  v_email text := lower(coalesce(auth.email(), ''));
begin
  select * into v_pc
  from public.prepared_cards
  where username = new.username and status = 'prepared';

  if not found then
    return new;
  end if;

  if v_pc.email is not null and v_pc.email <> '' and lower(v_pc.email) = v_email then
    return new;
  end if;

  raise exception 'This username is reserved';
end;
$$;

drop trigger if exists profiles_username_reservation on public.profiles;
create trigger profiles_username_reservation
  before insert or update of username on public.profiles
  for each row execute function public.enforce_username_reservation();

-- --------------------------------------------
-- Claim: after the person saves their profile, copy the prepared
-- design into their card_designs row (once).
-- --------------------------------------------
create or replace function public.claim_prepared_card()
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_uid uuid := auth.uid();
  v_email text := lower(coalesce(auth.email(), ''));
  v_username text;
  v_pc public.prepared_cards%rowtype;
  v_design jsonb;
begin
  if v_uid is null then
    raise exception 'User must be authenticated';
  end if;

  select username into v_username from public.profiles where id = v_uid;
  if v_username is null then
    return jsonb_build_object('claimed', false);
  end if;

  select * into v_pc
  from public.prepared_cards
  where username = v_username and status = 'prepared';

  if not found then
    return jsonb_build_object('claimed', false);
  end if;

  if v_pc.email is not null and v_pc.email <> '' and lower(v_pc.email) <> v_email then
    return jsonb_build_object('claimed', false, 'reason', 'email_mismatch');
  end if;

  v_design := v_pc.design;

  insert into public.card_designs
    (user_id, tier, layout, font, bg_color, accent_color,
     display_name, title, company, show_company,
     logo_data, logo_x, logo_y, logo_scale,
     front_logo_show, back_logo_show, back_logo_x, back_logo_y, back_logo_scale,
     updated_at)
  values
    (v_uid,
     v_design->>'tier',
     v_design->>'layout',
     v_design->>'font',
     v_design->>'bg_color',
     v_design->>'accent_color',
     v_design->>'display_name',
     v_design->>'title',
     v_design->>'company',
     coalesce((v_design->>'show_company')::boolean, true),
     v_design->>'logo_data',
     coalesce((v_design->>'logo_x')::numeric, 0.2),
     coalesce((v_design->>'logo_y')::numeric, 0.22),
     coalesce((v_design->>'logo_scale')::numeric, 0.16),
     coalesce((v_design->>'front_logo_show')::boolean, true),
     coalesce((v_design->>'back_logo_show')::boolean, false),
     coalesce((v_design->>'back_logo_x')::numeric, 0.5),
     coalesce((v_design->>'back_logo_y')::numeric, 0.4),
     coalesce((v_design->>'back_logo_scale')::numeric, 0.2),
     timezone('utc'::text, now()))
  on conflict (user_id) do nothing;

  update public.prepared_cards
  set status = 'claimed',
      claimed_by = v_uid,
      claimed_at = now(),
      updated_at = now()
  where id = v_pc.id;

  return jsonb_build_object('claimed', true);
end;
$$;

revoke all on function public.claim_prepared_card() from public, anon;
grant execute on function public.claim_prepared_card() to authenticated;

-- Check (read-only): the table exists
select table_name
from information_schema.tables
where table_schema = 'public' and table_name = 'prepared_cards';
