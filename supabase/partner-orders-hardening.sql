-- ============================================
-- PARTNER + ORDERS HARDENING (additive, idempotent)
-- Run AFTER supabase/partner-orders.sql. Safe to re-run.
-- Adds safeguards adopted from review; changes no existing data.
-- ============================================

-- 1. Design snapshot on the order itself (each order_cards row already
--    carries one; this makes the order self-contained for printing).
alter table public.orders
  add column if not exists design_snapshot jsonb;

update public.orders o
set design_snapshot = c.design
from (
  select distinct on (order_id) order_id, design
  from public.order_cards
  order by order_id, created_at
) c
where c.order_id = o.id
  and o.design_snapshot is null;

-- 2. Money integrity: totals must always add up, discount never
--    exceeds the card subtotal. Added NOT VALID then validated so the
--    run cannot fail on pre-existing rows without reporting them.
do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'orders_total_matches'
  ) then
    alter table public.orders
      add constraint orders_total_matches
      check (total_ngn = subtotal_ngn - discount_ngn + delivery_ngn)
      not valid;
  end if;
  if not exists (
    select 1 from pg_constraint where conname = 'orders_discount_within_subtotal'
  ) then
    alter table public.orders
      add constraint orders_discount_within_subtotal
      check (discount_ngn <= subtotal_ngn)
      not valid;
  end if;
end $$;

alter table public.orders validate constraint orders_total_matches;
alter table public.orders validate constraint orders_discount_within_subtotal;

-- 3. Fast open-order limit checks per customer.
create index if not exists orders_user_payment_idx
  on public.orders (user_id, payment_status);

-- Note: single-tier max 4 / Team min 5 and the 5 open-order limit are
-- enforced in the orders API (tier lives on order_cards, not orders),
-- and prices are always recomputed server-side from lib/card-pricing.ts,
-- never accepted from the browser.
