import type { SupabaseClient } from "@supabase/supabase-js";

// One-time single-use coupon codes (admin-created, no commission).
//
// Lifecycle, designed so a fake receipt can never burn a code:
//   available --order placed--> reserved (held for that one order only)
//   reserved  --payment CONFIRMED (Paystack verify/webhook, or admin
//                confirms a bank transfer against the bank credit)-->
//                consumed (gone forever, can never be reused)
//   reserved  --order cancelled / payment rejected / refunded /
//                reservation expires unpaid--> available again
//
// Uploading a receipt does NOT consume the code. Only confirmed
// payment does. Reservation is an atomic conditional update, so two
// orders racing for the same code cannot both hold it.
//
// Every helper is graceful before supabase/one-time-codes.sql is run:
// the table simply does not exist, lookups report "not a one-time
// code", and partner referral codes keep working as before.

export const ONE_TIME_RESERVATION_DAYS = 7;

export type OneTimeCode = {
  id: string;
  code: string;
  discount_percent: number;
  status: "available" | "reserved" | "consumed" | "disabled";
  expires_at: string | null;
  reserved_order_id: string | null;
  reserved_at: string | null;
};

function isMissingTable(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return (
    error.code === "42P01" ||
    error.code === "PGRST205" ||
    /one_time_codes/.test(error.message ?? "")
  );
}

function isExpired(row: OneTimeCode): boolean {
  return Boolean(row.expires_at && new Date(row.expires_at).getTime() <= Date.now());
}

/**
 * Look up a code for checkout pricing. Returns the discount only if
 * the code is available (or its old reservation has expired unpaid,
 * in which case it is released first). Null = not usable.
 */
export async function findUsableOneTimeCode(
  supabase: SupabaseClient,
  code: string,
): Promise<OneTimeCode | null> {
  const { data, error } = await supabase
    .from("one_time_codes")
    .select("id, code, discount_percent, status, expires_at, reserved_order_id, reserved_at")
    .eq("code", code)
    .maybeSingle();
  if (error) {
    if (!isMissingTable(error)) console.error("One-time code lookup failed:", error.code);
    return null;
  }
  if (!data) return null;
  const row = data as OneTimeCode;
  if (isExpired(row)) return null;
  if (row.status === "available") return row;

  // Lazy expiry: a reservation held unpaid too long frees the code.
  if (row.status === "reserved" && row.reserved_at && row.reserved_order_id) {
    const heldMs = Date.now() - new Date(row.reserved_at).getTime();
    if (heldMs > ONE_TIME_RESERVATION_DAYS * 24 * 60 * 60 * 1000) {
      const { data: heldOrder } = await supabase
        .from("orders")
        .select("payment_status, fulfilment_status")
        .eq("id", row.reserved_order_id)
        .maybeSingle();
      const unpaid =
        !heldOrder ||
        (heldOrder.payment_status !== "confirmed" &&
          heldOrder.fulfilment_status !== "delivered");
      if (unpaid) {
        await releaseOneTimeCode(supabase, row.reserved_order_id);
        return { ...row, status: "available", reserved_order_id: null };
      }
    }
  }
  return null;
}

/**
 * Atomically hold the code for a freshly created order. Returns
 * false if another order grabbed it first (or it was consumed /
 * disabled / expired in the meantime) - the caller must then cancel
 * the order it just created rather than honour the discount twice.
 */
export async function reserveOneTimeCode(
  supabase: SupabaseClient,
  codeId: string,
  orderId: string,
): Promise<boolean> {
  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from("one_time_codes")
    .update({
      status: "reserved",
      reserved_order_id: orderId,
      reserved_at: now,
      updated_at: now,
    })
    .eq("id", codeId)
    .eq("status", "available")
    .select("id");
  if (error) {
    console.error("One-time code reserve failed:", error.code);
    return false;
  }
  return Boolean(data && data.length > 0);
}

/**
 * Consume the code held by an order. Called ONLY when payment is
 * confirmed. Idempotent: consuming an already-consumed code for the
 * same order is a no-op. If the code was released after a rejected
 * receipt and is available again, a later confirmed payment on the
 * same order still consumes it.
 */
export async function consumeOneTimeCode(
  supabase: SupabaseClient,
  orderId: string,
): Promise<void> {
  const now = new Date().toISOString();
  // Normal path: reserved for this order.
  const { data, error } = await supabase
    .from("one_time_codes")
    .update({
      status: "consumed",
      consumed_order_id: orderId,
      consumed_at: now,
      updated_at: now,
    })
    .eq("reserved_order_id", orderId)
    .eq("status", "reserved")
    .select("id");
  if (error) {
    if (!isMissingTable(error)) console.error("One-time code consume failed:", error.code);
    return;
  }
  if (data && data.length > 0) return;

  // Re-upload path: code was released when a receipt was rejected,
  // then the customer paid properly on the same order. If it is
  // still available, consume it now; if someone else legitimately
  // took it in between, leave their reservation alone and log it -
  // the order was already priced, admin can see the discount.
  const { data: order } = await supabase
    .from("orders")
    .select("referral_code, partner_id")
    .eq("id", orderId)
    .maybeSingle();
  if (!order?.referral_code || order.partner_id) return;
  const { data: reclaimed, error: reclaimError } = await supabase
    .from("one_time_codes")
    .update({
      status: "consumed",
      reserved_order_id: orderId,
      consumed_order_id: orderId,
      consumed_at: now,
      updated_at: now,
    })
    .eq("code", order.referral_code as string)
    .eq("status", "available")
    .select("id");
  if (reclaimError) {
    if (!isMissingTable(reclaimError)) {
      console.error("One-time code reclaim failed:", reclaimError.code);
    }
  } else if (!reclaimed || reclaimed.length === 0) {
    console.error(
      "One-time code for confirmed order was no longer available:",
      order.referral_code,
    );
  }
}

/**
 * Release a reservation back to available (order cancelled, payment
 * rejected or refunded, reservation expired unpaid). Never releases
 * a consumed code.
 */
export async function releaseOneTimeCode(
  supabase: SupabaseClient,
  orderId: string,
): Promise<void> {
  const { error } = await supabase
    .from("one_time_codes")
    .update({
      status: "available",
      reserved_order_id: null,
      reserved_at: null,
      updated_at: new Date().toISOString(),
    })
    .eq("reserved_order_id", orderId)
    .eq("status", "reserved");
  if (error && !isMissingTable(error)) {
    console.error("One-time code release failed:", error.code);
  }
}
