import { NextResponse } from "next/server";
import { requireAdmin, adminNotFound } from "@/lib/admin-server";
import { UUID_RE, optionalText } from "@/lib/orders-server";
import {
  consumeOneTimeCode,
  releaseOneTimeCode,
} from "@/lib/one-time-codes";
import {
  PAYMENT_RECEIPTS_BUCKET,
  commissionRateForSale,
} from "@/lib/partner-orders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const FULFILMENT = ["pending", "printing", "packed", "shipped", "delivered", "cancelled"];
const CARD_STATUSES = [
  "pending", "printing", "printed", "packed", "shipped", "delivered", "cancelled", "refunded",
];

type Supabase = NonNullable<Awaited<ReturnType<typeof requireAdmin>>>;

/**
 * Commission ledger rows are created when an order is DELIVERED, not
 * when payment is confirmed: an eligible sale (agreement clause 1.1e)
 * is paid in cleared funds AND delivered, not cancelled/refunded.
 * Rate is frozen per card by the partner's running sale number, so
 * the tier-2 rise never backdates. Self-purchases earn nothing.
 * Idempotent: order_card_id is unique in the ledger.
 */
async function createCommissionOnDelivery(supabase: Supabase, orderId: string) {
  const { data: order } = await supabase
    .from("orders")
    .select("id, partner_id, self_purchase, payment_status")
    .eq("id", orderId)
    .maybeSingle();
  if (!order?.partner_id || order.self_purchase) return;
  if (order.payment_status !== "confirmed") return;

  const { data: partner } = await supabase
    .from("partners")
    .select("commission_ngn, commission_tier2_ngn, tier2_threshold")
    .eq("id", order.partner_id)
    .maybeSingle();
  if (!partner) return;

  const { data: cards } = await supabase
    .from("order_cards")
    .select("id, status")
    .eq("order_id", orderId)
    .order("created_at", { ascending: true });
  const eligible = (cards ?? []).filter(
    (c) => !["cancelled", "refunded"].includes(c.status as string),
  );
  if (eligible.length === 0) return;

  const { data: existing } = await supabase
    .from("commission_ledger")
    .select("order_card_id, sale_number, status")
    .eq("partner_id", order.partner_id);
  const already = new Set((existing ?? []).map((r) => r.order_card_id as string));
  let nextSale =
    Math.max(0, ...(existing ?? []).map((r) => r.sale_number as number)) + 1;

  const terms = {
    discountPercent: 0,
    commissionNgn: partner.commission_ngn as number,
    commissionTier2Ngn: partner.commission_tier2_ngn as number,
    tier2Threshold: partner.tier2_threshold as number,
  };
  const now = new Date().toISOString();
  for (const card of eligible) {
    if (already.has(card.id as string)) continue;
    const { error } = await supabase.from("commission_ledger").insert({
      partner_id: order.partner_id,
      order_id: orderId,
      order_card_id: card.id,
      sale_number: nextSale,
      rate_ngn: commissionRateForSale(nextSale, terms),
      status: "payable",
      payable_at: now,
      updated_at: now,
    });
    if (!error) nextSale += 1;
    else if (error.code !== "23505") {
      console.error("Commission ledger insert failed:", error.code);
    }
  }
}

async function voidCommission(supabase: Supabase, orderId: string) {
  await supabase
    .from("commission_ledger")
    .update({ status: "void", updated_at: new Date().toISOString() })
    .eq("order_id", orderId)
    .in("status", ["pending", "payable"]);
}

export async function GET(request: Request) {
  const supabase = await requireAdmin(request);
  if (!supabase) return adminNotFound();

  const { data: orders, error } = await supabase
    .from("orders")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(500);
  if (error) {
    console.error("Admin orders load failed:", error.code);
    return NextResponse.json({ error: "Could not load orders" }, { status: 500 });
  }

  const ids = (orders ?? []).map((o) => o.id as string);
  const { data: cards } = ids.length
    ? await supabase.from("order_cards").select("*").in("order_id", ids)
    : { data: [] };

  // Short-lived signed URLs so admin can view private receipts.
  const withReceipts = await Promise.all(
    (orders ?? []).map(async (order) => {
      let receiptUrl: string | null = null;
      if (order.receipt_path) {
        const { data } = await supabase.storage
          .from(PAYMENT_RECEIPTS_BUCKET)
          .createSignedUrl(order.receipt_path as string, 600);
        receiptUrl = data?.signedUrl ?? null;
      }
      return { ...order, receipt_url: receiptUrl };
    }),
  );

  return NextResponse.json(
    { orders: withReceipts, cards: cards ?? [] },
    { headers: { "Cache-Control": "no-store" } },
  );
}

/**
 * Admin actions on one order:
 * - confirm_payment: receipt checked against bank credit -> confirmed
 * - reject_payment: with reason; customer can re-upload
 * - refund: payment refunded, commission voided
 * - fulfilment_status: pending/printing/packed/shipped/delivered/cancelled
 *   (delivered creates commission ledger rows; cancelled voids them)
 * - card_status: per-card status update {cardId, cardStatus}
 */
export async function PATCH(request: Request) {
  const supabase = await requireAdmin(request);
  if (!supabase) return adminNotFound();

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const orderId = body.orderId;
  const action = body.action;
  if (typeof orderId !== "string" || !UUID_RE.test(orderId) || typeof action !== "string") {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const { data: order } = await supabase
    .from("orders")
    .select("*")
    .eq("id", orderId)
    .maybeSingle();
  if (!order) return NextResponse.json({ error: "Order not found" }, { status: 404 });

  const now = new Date().toISOString();
  const patch: Record<string, unknown> = { updated_at: now };

  if (action === "confirm_payment") {
    if (order.payment_status !== "receipt_uploaded") {
      return NextResponse.json(
        { error: "Only an uploaded receipt can be confirmed" },
        { status: 409 },
      );
    }
    patch.payment_status = "confirmed";
    patch.paid_at = now;
    patch.payment_rejected_reason = null;
  } else if (action === "reject_payment") {
    if (order.payment_status !== "receipt_uploaded") {
      return NextResponse.json(
        { error: "Only an uploaded receipt can be rejected" },
        { status: 409 },
      );
    }
    patch.payment_status = "rejected";
    patch.payment_rejected_reason =
      optionalText(body.reason, 500) ??
      "We could not match this receipt to a bank credit. Please check and upload again.";
  } else if (action === "refund") {
    patch.payment_status = "refunded";
    patch.fulfilment_status = "cancelled";
  } else if (action === "fulfilment_status") {
    const status = body.status;
    if (typeof status !== "string" || !FULFILMENT.includes(status)) {
      return NextResponse.json({ error: "Invalid status" }, { status: 400 });
    }
    if (status !== "cancelled" && order.payment_status !== "confirmed") {
      return NextResponse.json(
        { error: "Confirm payment before printing or delivery" },
        { status: 409 },
      );
    }
    patch.fulfilment_status = status;
    if (status === "delivered") patch.delivered_at = now;
  } else if (action === "card_status") {
    const cardId = body.cardId;
    const cardStatus = body.cardStatus;
    if (
      typeof cardId !== "string" || !UUID_RE.test(cardId) ||
      typeof cardStatus !== "string" || !CARD_STATUSES.includes(cardStatus)
    ) {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    }
    const { error } = await supabase
      .from("order_cards")
      .update({
        status: cardStatus,
        delivered_at: cardStatus === "delivered" ? now : null,
        updated_at: now,
      })
      .eq("id", cardId)
      .eq("order_id", orderId);
    if (error) {
      console.error("Card status update failed:", error.code);
      return NextResponse.json({ error: "Could not update the card" }, { status: 500 });
    }
    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } else {
    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  }

  const { data: updated, error } = await supabase
    .from("orders")
    .update(patch)
    .eq("id", orderId)
    .select("*")
    .single();
  if (error) {
    console.error("Admin order update failed:", error.code);
    return NextResponse.json({ error: "Could not update the order" }, { status: 500 });
  }

  if (action === "fulfilment_status" && patch.fulfilment_status === "delivered") {
    await supabase
      .from("order_cards")
      .update({ status: "delivered", delivered_at: now, updated_at: now })
      .eq("order_id", orderId)
      .not("status", "in", '("cancelled","refunded")');
    await createCommissionOnDelivery(supabase, orderId);
  }
  if (
    action === "refund" ||
    (action === "fulfilment_status" && patch.fulfilment_status === "cancelled")
  ) {
    await voidCommission(supabase, orderId);
  }

  // One-time codes: consumed ONLY on confirmed payment (here, admin
  // verified the bank credit). Rejected/cancelled/refunded releases
  // the reservation so the code can be used again.
  if (action === "confirm_payment") {
    await consumeOneTimeCode(supabase, orderId);
  }
  if (
    action === "reject_payment" ||
    action === "refund" ||
    (action === "fulfilment_status" && patch.fulfilment_status === "cancelled")
  ) {
    await releaseOneTimeCode(supabase, orderId);
  }

  return NextResponse.json(
    { order: updated },
    { headers: { "Cache-Control": "no-store" } },
  );
}
