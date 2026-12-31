# Referral Partner + Orders System - Plan

Branch: `muse/partner-orders-system` (local only, not pushed).
Status: foundation only - schema, migration SQL, pricing/commission logic.
No UI yet. Nothing here touches production until Faisal runs the SQL in
Supabase and merges a branch he chooses.

## Decisions locked in (Faisal, 30 Dec 2026)

| Card | Price | Unit cost | Notes |
|---|---|---|---|
| Essential | ₦9,500 | ₦3,390 | |
| Premium | ₦13,500 | ₦3,490 | small envelope included |
| Team/company | ₦10,000 | ₦3,390 | min 5 cards, logo included (Premium-level design), NO small envelope |

- Referral code gives customer 10% off card price (not delivery).
- Commission ₦1,000 per card; after a partner's 50th eligible sale,
  ₦1,500 per card for later sales only. Never backdated.
- Team orders ARE referral eligible: discount + commission per card,
  each card counts as one eligible sale toward the 50.
- Standard terms for every partner, but per-partner values stored in DB
  (rates, threshold, discount %, status) so one partner can be suspended
  or put on a promo without code changes.
- Eligible sale (agreement clause 1.1e): code entered at checkout, paid
  in full in cleared funds, delivered, not cancelled/refunded/reversed.
  Partner's own/staff purchases: discount yes, commission no (clause 4.3).
- Commission payable after delivery; monthly statement; bank details
  collected only after approval, never on the public form.

### Team profit check (the question Faisal asked Claude)
Team ₦10,000, cost ₦3,390:
- No code: profit ₦6,610/card (₦33,050 on a 5-card order)
- With code: customer pays ₦9,000, commission ₦1,000,
  profit ₦4,610/card (₦23,050 on 5 cards; ₦46,100 on 10 cards)
- At ₦1,500 tier: profit ₦4,110/card. Still healthy.

## Schema (supabase/partner-orders.sql)

All money is integer naira. RLS enabled, no direct anon/authenticated
access - same pattern as waitlist/card_designs. Public writes go through
API routes using the service role; admin through `requireAdmin`.

1. `partner_applications` - public /partners form submissions.
   name, business, email, phone, promotion_method, social_links,
   accepted_terms_at, status (new/approved/rejected), admin_note.
2. `partners` - approved partners. One row per partner, holds the
   referral `code` (unique, uppercase), status (active/suspended/ended),
   commission_ngn (1000), commission_tier2_ngn (1500),
   tier2_threshold (50), discount_percent (10), contact details,
   bank details (nullable, filled after approval), application_id link.
   Code lives on the partner row - one code per partner per agreement
   clause 3.1, so no separate referral_codes table needed yet.
3. `orders` - one checkout. customer user_id (nullable for guest/team
   contact), contact name/email/phone, delivery address fields,
   partner_id + referral_code snapshot, subtotal/discount/delivery/total,
   payment_status (awaiting_receipt/receipt_uploaded/confirmed/rejected/
   refunded), receipt_path + receipt_uploaded_at + rejection reason,
   payment_reference,
   fulfilment_status (pending/printing/packed/shipped/delivered/cancelled),
   self_purchase flag (clause 4.3), timestamps.
4. `order_cards` - one row per physical card in an order (per-card
   status): tier (essential/premium/team), unit_price_ngn snapshot,
   display name/title/company, username/profile link, design snapshot
   jsonb, status (pending/printing/printed/packed/shipped/delivered/
   cancelled/refunded), delivered_at. Team min-5 enforced in app logic
   and by a check via order kind.
5. `commission_ledger` - one row per card that earns commission.
   partner_id, order_id, order_card_id (unique - a card can only earn
   once), sale_number (partner's running eligible-sale count),
   rate_ngn actually applied, status (pending/payable/paid/void),
   payable_at, paid_at, statement_month. Voided on refund/cancel.
   The unique order_card_id + status flow makes double-paying and
   backdating structurally impossible: rate is frozen at creation.

RPC: `validate_referral_code(p_code)` - security definer, anon can call,
returns only {valid, discount_percent}. Never exposes partner identity,
rates or bank details. Suspended/ended partners return valid=false.

## Commission logic (lib/partner-orders.ts, pure functions)

- `commissionRateForSale(saleNumber, terms)` - sale 1..50 -> ₦1,000,
  51+ -> ₦1,500 (threshold from partner row).
- `priceOrder(items, {discountPercent, deliveryNgn})` - subtotal,
  10% card-only discount, total; validates Team min 5.
- `profitPerCard(tier, {withCode, commissionNgn})` - economics above.
- When an order is marked delivered: for each card, if partner present
  and not self_purchase, insert ledger row with next sale_number and
  frozen rate, status payable. Refund/cancel -> void unpaid rows.

## Build order (next steps, not in this foundation commit)

1. Faisal reviews this plan + SQL; runs SQL in Supabase when ready.
2. `/partners` page + application API (Turnstile + honeypot, copy the
   waitlist route pattern) + terms acceptance.
3. Admin Partners tab: applications approve/reject, Add partner,
   suspend, edit terms, bank details, commission statements.
4. Checkout/orders: order creation from designer, delivery form,
   referral code field using validate RPC, payment status (manual
   transfer confirmation first; gateway later), per-card statuses.
5. Monthly statement generation + mark-paid.
6. Update public Team price copy (₦10,000) wherever ₦8,500 appears -
   `lib/card-pricing.ts` is the single source; check cards/pricing pages.

## Decisions locked in (Faisal, 30 Dec 2026, step 2)

- Payment at launch: manual bank transfer, admin confirms payment in
  the admin tab before printing. Gateway (Paystack/Flutterwave) later.
- Delivery: FCT (Abuja) only for now. Non-FCT addresses are rejected
  in validation with a friendly message (`isDeliveryAreaServed` in
  lib/partner-orders.ts). One fixed delivery fee for every FCT
  address: ₦2,800 (`DELIVERY_FEE_NGN`, Faisal 30 Dec 2026) - no
  distance-based pricing, so every customer sees the same fee.
- Checkout: account required, no guest checkout. Rationale: the card
  is tied to the customer's profile/design, so an account prevents
  orphan orders with no profile to link; order history, reorders and
  support all hang off the account; a team organiser orders under
  their own account for the group.

## Step 2 built (30 Dec 2026)

- `/partners` public page: programme explanation (10% discount,
  ₦1,000/card, ₦1,500 after 50 sales, Team eligible, standard terms,
  approval required, bank details after approval). Framed as "apply
  now, orders open soon" - does not claim checkout is live.
- Application form + `POST /api/partner-applications`: name, business,
  email, phone, promotion method, social links, required terms tick.
  Turnstile + honeypot + origin check copied from the waitlist route;
  service-role insert into `partner_applications`; an existing open
  application from the same email returns ok without saving a duplicate.

## Step 3 built (30 Dec 2026)

- Admin Partners tab (`/admin/partners`, linked in the admin shell):
  applications list (new/all) with full details, approve (creates the
  partner with a generated readable referral code, standard terms) /
  reject; Add partner manually with auto or custom code; partners list
  with code, terms, sales count and commission owed/paid from the
  ledger; status toggle (active/suspended/ended); per-partner edit of
  discount %, commission rates, tier-2 threshold, bank details, note.
- API `app/api/admin/partners/route.ts`: `requireAdmin` + service role
  like every other admin route. Code generation is name-based
  (business name first, company suffixes stripped), then BASE2, BASE3...
  on collision, retrying on unique-violation so simultaneous approvals
  cannot clash. Custom codes validated (3-32 letters/numbers/hyphens,
  reserved words blocked).
- Fixed FCT delivery fee set: ₦2,800.

## Step 4 built (30 Dec 2026)

- Checkout (`/checkout`, account required): order from the saved design
  (Essential/Premium quantity, or Team min 5 with one entry per person),
  delivery form with FCT-only validation + flat ₦2,800 fee, referral code
  checked live via `validate_referral_code` RPC and re-validated
  server-side (10% off cards, never delivery). Self-purchase flagged when
  the partner email matches the account email (discount yes, commission no).
- Bank transfer + receipt upload: order starts `awaiting_receipt`; the
  customer sees transfer instructions (bank details are PLACEHOLDERS in
  `PAYMENT_BANK_DETAILS`, lib/partner-orders.ts - Faisal to fill before
  launch) with the order reference as narration, then uploads the receipt
  (JPG/PNG/WebP/PDF, max 5 MB) to the private `payment-receipts` bucket
  under {user_id}/{order_id}/... Order moves to `receipt_uploaded`.
- The SQL file now also creates that private bucket (5 MB, image/PDF mime
  types) with storage policies: customers upload/read/replace only under
  their own user-id folder, admins read all, no public access. One SQL
  run sets up tables + bucket together.
- Customer orders (`/orders`): own orders, payment/fulfilment/per-card
  status, re-upload after a rejection with the admin's reason shown.
- Admin Orders tab (`/admin/orders`): list with signed receipt links,
  confirm payment (receipt + bank credit) / reject with reason / refund,
  fulfilment status, per-card status. Printing/delivery blocked until
  payment is confirmed.
- Commission ledger rows are created on DELIVERY (not payment
  confirmation): an eligible sale is paid in cleared funds AND delivered
  (clause 1.1e). Rate frozen by sale number; refund/cancel voids unpaid
  rows; self-purchases earn nothing.

## Open decisions for Faisal

- Shorter standard partner agreement for ordinary partners (Claude
  offered; Netservices agreement is the full version).
- Lawyer review of agreement before signing (tax, data protection,
  court clause) - still outstanding per Claude's note.
- Fill real bank details in `PAYMENT_BANK_DETAILS` before checkout launch.

## Polish + hardening (31 Dec 2026)

- Navigation: Partners in top menu + footer, Orders in account
  dropdown (desktop + mobile menu).
- Referral links: /cards?ref=CODE (or /checkout?ref=CODE) saves the
  code on the device, shows a confirmation, prefills + validates at
  checkout. Server re-validates before discounting.
- Safeguards adopted from Claude's alternative design: prices always
  recomputed server-side from lib/card-pricing.ts (never from the
  browser); Essential/Premium max 4 per order (5+ must be Team),
  enforced in priceOrder, API and checkout UI; max 5 unpaid open
  orders per customer; design snapshot on order_cards and (after
  supabase/partner-orders-hardening.sql) on orders too, with the API
  falling back gracefully until that SQL is run. Hardening SQL is
  additive/idempotent: design_snapshot column + backfill, money
  total constraints, open-order index.
- Animations: checkout progress steps (Design -> Delivery -> Payment
  -> Done), animated order-placed success mark, page entrances and
  staggered cards on /partners and /orders, hover lift. All respect
  prefers-reduced-motion (framer-motion already in project).

## Polish pass 3 (31 Dec 2026)

- Partner referral codes are editable in admin Partners (Edit panel):
  3-32 uppercase letters/numbers/hyphens, uniqueness + reserved codes
  enforced server-side (requireAdmin PATCH). UI warns old codes and
  ?ref= links stop working; past orders keep their recorded code.
- Liquid-glass password field (matching OTP boxes) on sign-in and
  sign-up: morphing show/hide eye, animated 5-segment strength meter.
- More motion, all reduced-motion aware: card preview tilt on hover
  (desktop fine-pointer only; designer front/back + My Card profile),
  animated admin KPI/stat counters, confetti-lite burst on order
  placed only, floating empty-state icon (orders now uses EmptyState),
  toast slide-in with fade/scale, stronger primary-button press scale,
  page fade kept opacity-only (transform would break the fixed nav).

## Polish pass 4 (31 Dec 2026)

- "Password that stands up" on sign-in/sign-up: one masked 3D tile per
  character stands on the field; weak passwords topple with a playful
  message, middling wobble, strong stand firm with a bounce. Tiles
  never reveal characters. Reduced-motion: static tiles, no toppling.
- Buy-now OrderButton: pill, teal fill sweep on tap, cart rolls
  through, label/price slide, tick draws in. Used on My Card banner
  and My NFC card section; checkout keeps ConfirmButton morph.
- My Card Share is now the radial SHARE pill: circular options pop
  out in a staggered spring arc (Copy/WhatsApp/X/native), anchored
  left and sized to fit narrow phones, closes on outside tap/Escape.
