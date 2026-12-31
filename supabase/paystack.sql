-- ============================================
-- PAYSTACK PAYMENTS (additive, idempotent)
-- Run once in the Supabase SQL editor.
-- payment_reference already exists (partner-orders.sql) and now
-- stores the Paystack transaction reference. This file only adds
-- payment_method so admin can tell Paystack from bank transfer.
-- The app confirms Paystack orders even before this runs; the
-- column just makes the method explicit.
-- ============================================

alter table public.orders
  add column if not exists payment_method text
  check (payment_method is null
         or payment_method in ('bank_transfer', 'paystack'));

-- Backfill: confirmed orders with a receipt were bank transfer.
update public.orders
set payment_method = 'bank_transfer'
where payment_method is null
  and receipt_path is not null;

create index if not exists orders_payment_reference_idx
  on public.orders (payment_reference)
  where payment_reference is not null;
