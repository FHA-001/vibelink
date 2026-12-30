-- ============================================
-- REFERRAL PARTNERS + ORDERS
-- ============================================
-- Foundation for the referral partner programme and card orders.
-- Standard terms: customer gets 10% off card price with a partner code;
-- partner earns ₦1,000 per delivered card, ₦1,500 per card after their
-- 50th eligible sale (later sales only, never backdated). Team orders
-- (min 5 cards) are eligible per card like any other order.
-- Per-partner values live on the partners row so one partner can be
-- suspended or put on different terms without a code change.
-- No direct table access: public writes go through API routes using the
-- service role (same pattern as waitlist), admin through requireAdmin.
-- Safe to run more than once. Run in the Supabase SQL Editor.
-- ============================================

begin;

-- ---------- Partner applications (public /partners form) ----------
create table if not exists public.partner_applications (
  id uuid primary key default gen_random_uuid(),
  full_name text not null check (char_length(full_name) between 1 and 120),
  business_name text check (business_name is null or char_length(business_name) <= 160),
  email text not null check (char_length(email) <= 254),
  phone text not null check (char_length(phone) between 5 and 32),
  promotion_method text not null check (char_length(promotion_method) between 1 and 2000),
  social_links text check (social_links is null or char_length(social_links) <= 1000),
  accepted_terms_at timestamptz not null,
  status text not null default 'new'
    check (status in ('new', 'approved', 'rejected')),
  admin_note text check (admin_note is null or char_length(admin_note) <= 1000),
  created_at timestamptz not null default timezone('utc'::text, now()),
  updated_at timestamptz not null default timezone('utc'::text, now())
);

create index if not exists partner_applications_status_idx
  on public.partner_applications (status, created_at desc);

-- ---------- Partners (approved; one referral code each) ----------
create table if not exists public.partners (
  id uuid primary key default gen_random_uuid(),
  application_id uuid references public.partner_applications(id) on delete set null,
  full_name text not null check (char_length(full_name) between 1 and 120),
  business_name text check (business_name is null or char_length(business_name) <= 160),
  email text not null check (char_length(email) <= 254),
  phone text check (phone is null or char_length(phone) <= 32),
  -- Referral code customers type at checkout. Stored uppercase.
  code text not null unique
    check (code = upper(code) and char_length(code) between 3 and 32),
  status text not null default 'active'
    check (status in ('active', 'suspended', 'ended')),
  -- Standard terms, editable per partner.
  discount_percent integer not null default 10
    check (discount_percent between 0 and 50),
  commission_ngn integer not null default 1000 check (commission_ngn >= 0),
  commission_tier2_ngn integer not null default 1500
    check (commission_tier2_ngn >= 0),
  tier2_threshold integer not null default 50 check (tier2_threshold >= 0),
  -- Bank details are collected after approval only, never on the public form.
  bank_name text check (bank_name is null or char_length(bank_name) <= 120),
  bank_account_name text
    check (bank_account_name is null or char_length(bank_account_name) <= 160),
  bank_account_number text
    check (bank_account_number is null or char_length(bank_account_number) <= 32),
  admin_note text check (admin_note is null or char_length(admin_note) <= 1000),
  created_at timestamptz not null default timezone('utc'::text, now()),
  updated_at timestamptz not null default timezone('utc'::text, now())
);

-- ---------- Orders ----------
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  -- Human-friendly reference shown to customers and on partner statements.
  reference text not null unique,
  user_id uuid references auth.users(id) on delete set null,
  contact_name text not null check (char_length(contact_name) between 1 and 160),
  contact_email text not null check (char_length(contact_email) <= 254),
  contact_phone text not null check (char_length(contact_phone) between 5 and 32),
  -- Delivery details
  delivery_address text not null check (char_length(delivery_address) between 1 and 500),
  delivery_city text not null check (char_length(delivery_city) between 1 and 120),
  delivery_state text not null check (char_length(delivery_state) between 1 and 120),
  delivery_note text check (delivery_note is null or char_length(delivery_note) <= 500),
  -- Referral snapshot: code as entered, partner resolved at order time.
  partner_id uuid references public.partners(id) on delete set null,
  referral_code text check (referral_code is null or char_length(referral_code) <= 32),
  -- Partner/staff buying for themselves: discount yes, commission no.
  self_purchase boolean not null default false,
  -- Money, integer naira. Discount applies to cards only, never delivery.
  subtotal_ngn integer not null check (subtotal_ngn >= 0),
  discount_ngn integer not null default 0 check (discount_ngn >= 0),
  delivery_ngn integer not null default 0 check (delivery_ngn >= 0),
  total_ngn integer not null check (total_ngn >= 0),
  -- Manual bank transfer flow: customer transfers, uploads the receipt,
  -- admin confirms against the bank credit before printing starts.
  payment_status text not null default 'awaiting_receipt'
    check (payment_status in ('awaiting_receipt', 'receipt_uploaded',
                              'confirmed', 'rejected', 'refunded')),
  payment_reference text
    check (payment_reference is null or char_length(payment_reference) <= 160),
  -- Path inside the private payment-receipts storage bucket:
  -- {user_id}/{order_id}/{timestamp}.{ext}
  receipt_path text
    check (receipt_path is null or char_length(receipt_path) <= 300),
  receipt_uploaded_at timestamptz,
  payment_rejected_reason text
    check (payment_rejected_reason is null
           or char_length(payment_rejected_reason) <= 500),
  paid_at timestamptz,
  fulfilment_status text not null default 'pending'
    check (fulfilment_status in
      ('pending', 'printing', 'packed', 'shipped', 'delivered', 'cancelled')),
  delivered_at timestamptz,
  created_at timestamptz not null default timezone('utc'::text, now()),
  updated_at timestamptz not null default timezone('utc'::text, now()),
  check (total_ngn = subtotal_ngn - discount_ngn + delivery_ngn)
);

create index if not exists orders_partner_idx
  on public.orders (partner_id, created_at desc);
create index if not exists orders_status_idx
  on public.orders (payment_status, fulfilment_status, created_at desc);

-- ---------- Order cards (one row per physical card) ----------
create table if not exists public.order_cards (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  tier text not null check (tier in ('essential', 'premium', 'team')),
  unit_price_ngn integer not null check (unit_price_ngn >= 0),
  display_name text not null check (char_length(display_name) between 1 and 80),
  title text check (title is null or char_length(title) <= 80),
  company text check (company is null or char_length(company) <= 120),
  username text check (username is null or char_length(username) <= 40),
  -- Design choices snapshot at order time, so later design edits never
  -- change what gets printed.
  design jsonb not null default '{}'::jsonb,
  status text not null default 'pending'
    check (status in ('pending', 'printing', 'printed', 'packed',
                      'shipped', 'delivered', 'cancelled', 'refunded')),
  delivered_at timestamptz,
  created_at timestamptz not null default timezone('utc'::text, now()),
  updated_at timestamptz not null default timezone('utc'::text, now())
);

create index if not exists order_cards_order_idx
  on public.order_cards (order_id);

-- ---------- Commission ledger (one row per card that earns) ----------
-- rate_ngn is frozen when the row is created, so the tier-2 rise can
-- never backdate. order_card_id is unique: a card earns at most once.
create table if not exists public.commission_ledger (
  id uuid primary key default gen_random_uuid(),
  partner_id uuid not null references public.partners(id) on delete restrict,
  order_id uuid not null references public.orders(id) on delete restrict,
  order_card_id uuid not null unique
    references public.order_cards(id) on delete restrict,
  -- Partner's running eligible-sale count (1st, 2nd, ... 51st sale).
  sale_number integer not null check (sale_number >= 1),
  rate_ngn integer not null check (rate_ngn >= 0),
  status text not null default 'pending'
    check (status in ('pending', 'payable', 'paid', 'void')),
  payable_at timestamptz,
  paid_at timestamptz,
  statement_month date,
  created_at timestamptz not null default timezone('utc'::text, now()),
  updated_at timestamptz not null default timezone('utc'::text, now()),
  unique (partner_id, sale_number)
);

create index if not exists commission_ledger_partner_idx
  on public.commission_ledger (partner_id, status, created_at desc);

-- ---------- Lock everything down ----------
alter table public.partner_applications enable row level security;
alter table public.partners enable row level security;
alter table public.orders enable row level security;
alter table public.order_cards enable row level security;
alter table public.commission_ledger enable row level security;

revoke all on public.partner_applications from anon, authenticated;
revoke all on public.partners from anon, authenticated;
revoke all on public.orders from anon, authenticated;
revoke all on public.order_cards from anon, authenticated;
revoke all on public.commission_ledger from anon, authenticated;

-- ---------- Public referral-code check for checkout ----------
-- Returns only whether the code works and the discount. Never exposes
-- the partner's identity, commission rates or bank details.
create or replace function public.validate_referral_code(p_code text)
returns jsonb
language plpgsql
security definer
set search_path to 'pg_catalog', 'public'
as $$
declare
  v_discount integer;
begin
  if p_code is null or char_length(trim(p_code)) = 0 then
    return jsonb_build_object('valid', false, 'discount_percent', 0);
  end if;

  select discount_percent into v_discount
  from public.partners
  where code = upper(trim(p_code)) and status = 'active';

  if v_discount is null then
    return jsonb_build_object('valid', false, 'discount_percent', 0);
  end if;

  return jsonb_build_object('valid', true, 'discount_percent', v_discount);
end;
$$;

revoke all on function public.validate_referral_code(text) from public;
grant execute on function public.validate_referral_code(text) to anon, authenticated;

-- ---------- Private payment-receipts storage bucket ----------
-- Customers upload their bank-transfer receipt here. Private bucket:
-- no public access. A customer can only reach files under their own
-- user-id folder; admins can read all receipts to confirm payment.
-- The service role (API routes) bypasses these policies.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'payment-receipts',
  'payment-receipts',
  false,
  5242880, -- 5 MB
  array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Customers upload own payment receipts" on storage.objects;
create policy "Customers upload own payment receipts"
on storage.objects for insert
to authenticated
with check (
  bucket_id = 'payment-receipts'
  and (storage.foldername(name))[1] = auth.uid()::text
);

drop policy if exists "Customers read own payment receipts" on storage.objects;
create policy "Customers read own payment receipts"
on storage.objects for select
to authenticated
using (
  bucket_id = 'payment-receipts'
  and (storage.foldername(name))[1] = auth.uid()::text
);

drop policy if exists "Customers replace own payment receipts" on storage.objects;
create policy "Customers replace own payment receipts"
on storage.objects for update
to authenticated
using (
  bucket_id = 'payment-receipts'
  and (storage.foldername(name))[1] = auth.uid()::text
)
with check (
  bucket_id = 'payment-receipts'
  and (storage.foldername(name))[1] = auth.uid()::text
);

drop policy if exists "Admins read payment receipts" on storage.objects;
create policy "Admins read payment receipts"
on storage.objects for select
to authenticated
using (
  bucket_id = 'payment-receipts'
  and exists (
    select 1 from public.profiles
    where profiles.id = auth.uid() and profiles.is_admin = true
  )
);

commit;
