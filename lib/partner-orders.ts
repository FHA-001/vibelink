// Referral partner + orders economics. Pure functions, no imports, so
// pages, API routes and tests can all use them. Prices themselves live in
// lib/card-pricing.ts; unit costs live here because only admin/profit
// views need them, never public pages.

import { CARD_PRICES } from "./card-pricing";

export type CardTier = "essential" | "premium" | "team";

export const TEAM_MIN_CARDS = 5;

// Essential/Premium are single-person cards: 5 or more of the same
// design is a Team order (one shared company design, min 5).
export const SINGLE_TIER_MAX_CARDS = 4;

// A customer can only have this many unpaid orders open at once, so
// abandoned checkouts cannot pile up (or be used to spam orders).
export const MAX_OPEN_ORDERS = 5;

// What one card costs to produce and package (Faisal, 30 Dec 2026).
// Premium includes the small envelope; Team is packaged without it.
export const CARD_UNIT_COSTS: Record<CardTier, number> = {
  essential: 3390,
  premium: 3490,
  team: 3390,
};

// Standard partner terms. Each partner row in the database carries its
// own copy of these values so terms can differ per partner.
export const STANDARD_PARTNER_TERMS = {
  discountPercent: 10,
  commissionNgn: 1000,
  commissionTier2Ngn: 1500,
  tier2Threshold: 25,
} as const;

export type PartnerTerms = {
  discountPercent: number;
  commissionNgn: number;
  commissionTier2Ngn: number;
  tier2Threshold: number;
};

/**
 * Commission for a partner's Nth eligible sale (1-based).
 * Sales 1..threshold earn the base rate; sales after the threshold earn
 * the tier-2 rate. Forward-looking only - earlier sales never change.
 */
export function commissionRateForSale(
  saleNumber: number,
  terms: PartnerTerms = STANDARD_PARTNER_TERMS,
): number {
  if (!Number.isInteger(saleNumber) || saleNumber < 1) {
    throw new Error("saleNumber must be a positive integer");
  }
  return saleNumber > terms.tier2Threshold
    ? terms.commissionTier2Ngn
    : terms.commissionNgn;
}

export type OrderItem = { tier: CardTier; quantity: number };

export type PricedOrder = {
  cardCount: number;
  subtotalNgn: number;
  discountNgn: number;
  deliveryNgn: number;
  totalNgn: number;
};

/**
 * Price an order. The referral discount applies to the card subtotal
 * only, never to delivery. Team cards require at least TEAM_MIN_CARDS
 * team cards in the order.
 *
 * Each item is one design. Essential/Premium designs are capped at
 * SINGLE_TIER_MAX_CARDS copies each (5+ of the same design is a Team
 * order), but one order can hold several different designs, so the
 * non-team total may exceed that cap across designs.
 */
export function priceOrder(
  items: OrderItem[],
  options: { discountPercent?: number; deliveryNgn?: number } = {},
): PricedOrder {
  const discountPercent = options.discountPercent ?? 0;
  const deliveryNgn = options.deliveryNgn ?? 0;
  if (discountPercent < 0 || discountPercent > 50) {
    throw new Error("discountPercent must be between 0 and 50");
  }
  if (deliveryNgn < 0) throw new Error("deliveryNgn cannot be negative");

  let cardCount = 0;
  let teamCount = 0;
  let subtotalNgn = 0;
  for (const item of items) {
    if (!(item.tier in CARD_PRICES)) {
      throw new Error("Unknown card type");
    }
    if (!Number.isInteger(item.quantity) || item.quantity < 1) {
      throw new Error("quantity must be a positive integer");
    }
    if (item.tier !== "team" && item.quantity > SINGLE_TIER_MAX_CARDS) {
      throw new Error(
        `For ${TEAM_MIN_CARDS} or more cards, please choose Team`,
      );
    }
    cardCount += item.quantity;
    if (item.tier === "team") teamCount += item.quantity;
    subtotalNgn += CARD_PRICES[item.tier] * item.quantity;
  }
  if (cardCount === 0) throw new Error("An order needs at least one card");
  if (teamCount > 0 && teamCount < TEAM_MIN_CARDS) {
    throw new Error(`Team orders need at least ${TEAM_MIN_CARDS} cards`);
  }

  const discountNgn = Math.round((subtotalNgn * discountPercent) / 100);
  return {
    cardCount,
    subtotalNgn,
    discountNgn,
    deliveryNgn,
    totalNgn: subtotalNgn - discountNgn + deliveryNgn,
  };
}

/**
 * Profit on one card after production cost, referral discount and
 * commission. Delivery is charged separately and excluded.
 */
export function profitPerCard(
  tier: CardTier,
  options: { withCode?: boolean; commissionNgn?: number } = {},
): number {
  const price = CARD_PRICES[tier];
  const customerPays = options.withCode
    ? price - Math.round((price * STANDARD_PARTNER_TERMS.discountPercent) / 100)
    : price;
  const commission = options.withCode
    ? options.commissionNgn ?? STANDARD_PARTNER_TERMS.commissionNgn
    : 0;
  return customerPays - CARD_UNIT_COSTS[tier] - commission;
}

// Delivery: FCT (Abuja) only for now, one fixed fee for every FCT
// address (Faisal, 30 Dec 2026) - no distance-based pricing.
export const DELIVERY_FEE_NGN = 2800;
export const DELIVERY_AREA_LABEL = "FCT (Abuja)";

const FCT_ALIASES = new Set([
  "fct",
  "federal capital territory",
  "abuja",
  "fct abuja",
  "abuja fct",
]);

/** True only for delivery addresses inside the FCT (Abuja). */
export function isDeliveryAreaServed(state: string): boolean {
  return FCT_ALIASES.has(state.trim().toLowerCase().replace(/\s+/g, " "));
}

export const DELIVERY_AREA_MESSAGE =
  "Delivery is only available within the FCT (Abuja) for now. We will expand to more areas soon.";

// Manual bank transfer (Faisal, 30 Dec 2026): the customer transfers,
// uploads the receipt, and admin confirms against the bank credit
// before printing. TODO(Faisal): replace these placeholders with the
// real account customers should pay into before checkout goes live.
export const PAYMENT_BANK_DETAILS = {
  bankName: "UBA",
  accountName: "Faisal Ahmed Habib",
  accountNumber: "2355518719",
} as const;

export const PAYMENT_RECEIPTS_BUCKET = "payment-receipts";
export const RECEIPT_MAX_BYTES = 5 * 1024 * 1024; // 5 MB, matches bucket
export const RECEIPT_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
] as const;

export type PaymentStatus =
  | "awaiting_receipt"
  | "receipt_uploaded"
  | "confirmed"
  | "rejected"
  | "refunded";

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  awaiting_receipt: "Awaiting payment receipt",
  receipt_uploaded: "Receipt uploaded - awaiting confirmation",
  confirmed: "Payment confirmed",
  rejected: "Payment not confirmed - please check and re-upload",
  refunded: "Refunded",
};
