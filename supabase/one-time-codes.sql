-- ============================================
-- ONE-TIME SINGLE-USE CODES + PAYSTACK FEE RECORD
-- ============================================
-- Admin-created coupon codes usable by one person once. A code is
-- RESERVED when an order is placed and only CONSUMED when payment is
-- confirmed (Paystack verify/webhook, or admin confirms a bank
-- transfer). A fake receipt upload therefore never burns a code;
-- cancelled/rejected/refunded orders release the reservation.
-- Also: partner tier-2 milestone default drops 50 -> 25 for NEW
-- partners (existing partners keep their row values, editable in
-- admin), and orders gain payment amount/fee columns so a Paystack
-- "customer bears the fee" charge can be recorded.
-- Additive and idempotent. Run in the Supabase SQL Editor.
-- ============================================

begin;

create table if not exists public.one_time_codes (
  id uuid primary key default gen_random_uuid(),
  code text not null unique
    check (code = upper(code) and char_length(code) between 3 and 32),
  discount_percent integer not null
    check (discount_percent between 1 and 50),
  note text check (note is null or char_length(note) <= 300),
  status text not null default 'available'
    check (status in ('available', 'reserved', 'consumed', 'disabled')),
  expires_at timestamptz,
  reserved_order_id uuid references public.orders(id) on delete set null,
  reserved_at timestamptz,
  consumed_order_id uuid references public.orders(id) on delete set null,
  consumed_at timestamptz,
  created_at timestamptz not null default timezone('utc'::text, now()),
  updated_at timestamptz not null default timezone('utc'::text, now())
);

create index if not exists one_time_codes_status_idx
  on public.one_time_codes (status, created_at desc);
create index if not exists one_time_codes_reserved_order_idx
  on public.one_time_codes (reserved_order_id);

-- No direct access: only the service role (API routes) touches this.
alter table public.one_time_codes enable row level security;
revoke all on public.one_time_codes from anon, authenticated;

-- Paystack amount actually paid + fee portion (customer-bears-fee).
alter table public.orders
  add column if not exists payment_amount_ngn integer
    check (payment_amount_ngn is null or payment_amount_ngn >= 0);
alter table public.orders
  add column if not exists payment_fee_ngn integer
    check (payment_fee_ngn is null or payment_fee_ngn >= 0);

-- New partners earn the higher commission after 25 sales, not 50.
-- Existing partner rows are untouched (admin can edit per partner).
alter table public.partners
  alter column tier2_threshold set default 25;

-- Checkout code validation now recognises one-time codes too, so the
-- same referral field works for both. Only AVAILABLE, unexpired
-- one-time codes validate; reserved/consumed ones do not.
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
    select discount_percent into v_discount
    from public.one_time_codes
    where code = upper(trim(p_code))
      and status = 'available'
      and (expires_at is null or expires_at > now());
  end if;

  if v_discount is null then
    return jsonb_build_object('valid', false, 'discount_percent', 0);
  end if;

  return jsonb_build_object('valid', true, 'discount_percent', v_discount);
end;
$$;

revoke all on function public.validate_referral_code(text) from public;
grant execute on function public.validate_referral_code(text) to anon, authenticated;

commit;
