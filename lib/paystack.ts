import { createHmac, timingSafeEqual } from "crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { consumeOneTimeCode } from "./one-time-codes";

// Server-only Paystack helpers. The secret key never leaves the
// server; the browser only receives an authorization_url to redirect
// to. If the keys are not set, every helper reports "not configured"
// quietly and manual bank transfer keeps working exactly as before.

const PAYSTACK_API = "https://api.paystack.co";

export function paystackSecretKey(): string | null {
  const key = process.env.PAYSTACK_SECRET_KEY?.trim();
  return key ? key : null;
}

export function isPaystackConfigured(): boolean {
  return Boolean(
    paystackSecretKey() && process.env.NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY?.trim(),
  );
}

export type PaystackTransaction = {
  status: string; // "success" | "failed" | "abandoned" | ...
  reference: string;
  amount: number; // kobo
  currency: string;
  paid_at?: string | null;
  metadata?: Record<string, unknown> | null;
};

async function paystackFetch(
  path: string,
  init?: RequestInit,
): Promise<{ ok: boolean; status: number; json: Record<string, unknown> }> {
  const secret = paystackSecretKey();
  if (!secret) return { ok: false, status: 503, json: {} };
  const res = await fetch(`${PAYSTACK_API}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${secret}`,
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
    cache: "no-store",
  });
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  return { ok: res.ok, status: res.status, json };
}

/**
 * Start a Paystack transaction for an order. Amount and reference
 * come from the order row on the server, never from the browser.
 * Reference is the order reference; if Paystack rejects it as a
 * duplicate (customer retrying after an abandoned attempt), retry
 * once with a suffix and remember that reference on the order.
 */
export async function initializePaystackPayment(order: {
  id: string;
  reference: string;
  total_ngn: number;
  contact_email: string;
}, callbackUrl: string): Promise<
  | { ok: true; authorizationUrl: string; reference: string }
  | { ok: false; error: string }
> {
  const attempt = async (reference: string) =>
    paystackFetch("/transaction/initialize", {
      method: "POST",
      body: JSON.stringify({
        email: order.contact_email,
        amount: order.total_ngn * 100, // kobo
        currency: "NGN",
        reference,
        callback_url: callbackUrl,
        metadata: { order_id: order.id, order_reference: order.reference },
      }),
    });

  let reference = order.reference;
  let result = await attempt(reference);
  if (!result.ok) {
    const message = String(result.json.message ?? "");
    if (/duplicate|already exists/i.test(message)) {
      reference = `${order.reference}-${Date.now().toString(36).toUpperCase()}`;
      result = await attempt(reference);
    }
  }
  const data = (result.json.data ?? {}) as Record<string, unknown>;
  const authorizationUrl = data.authorization_url;
  if (!result.ok || typeof authorizationUrl !== "string") {
    console.error("Paystack initialize failed:", result.status);
    return { ok: false, error: "Could not start Paystack payment. Please try bank transfer." };
  }
  return { ok: true, authorizationUrl, reference };
}

/** Ask Paystack directly whether a transaction really succeeded. */
export async function verifyPaystackTransaction(
  reference: string,
): Promise<PaystackTransaction | null> {
  const result = await paystackFetch(
    `/transaction/verify/${encodeURIComponent(reference)}`,
  );
  if (!result.ok) return null;
  const data = (result.json.data ?? {}) as Record<string, unknown>;
  if (typeof data.reference !== "string" || typeof data.amount !== "number") {
    return null;
  }
  return {
    status: String(data.status ?? ""),
    reference: data.reference,
    amount: data.amount,
    currency: String(data.currency ?? ""),
    paid_at: (data.paid_at as string | null) ?? null,
    metadata: (data.metadata as Record<string, unknown> | null) ?? null,
  };
}

/** Verify the x-paystack-signature header (HMAC SHA512 of raw body). */
export function isValidPaystackSignature(rawBody: string, signature: string | null): boolean {
  const secret = paystackSecretKey();
  if (!secret || !signature) return false;
  const expected = createHmac("sha512", secret).update(rawBody).digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(signature.trim().toLowerCase());
  return a.length === b.length && timingSafeEqual(a, b);
}

export type ConfirmResult =
  | { outcome: "confirmed"; orderReference: string }
  | { outcome: "already_confirmed"; orderReference: string }
  | { outcome: "rejected"; reason: string };

/**
 * Confirm an order from a verified Paystack transaction. Shared by
 * the verify endpoint and the webhook, and idempotent: whichever
 * arrives second sees the order already confirmed and does nothing
 * (no duplicate push alert). Amount is checked against the order
 * row total, never trusted from the transaction alone.
 */
export async function confirmOrderFromPaystack(
  supabase: SupabaseClient,
  txn: PaystackTransaction,
): Promise<ConfirmResult> {
  if (txn.status !== "success") {
    return { outcome: "rejected", reason: "Transaction not successful" };
  }
  if (txn.currency !== "NGN") {
    return { outcome: "rejected", reason: "Unexpected currency" };
  }

  const metadataOrderId =
    typeof txn.metadata?.order_id === "string" ? txn.metadata.order_id : null;

  // Find the order by stored Paystack reference, then by order
  // reference, then by the order id we put in metadata.
  let order: Record<string, unknown> | null = null;
  for (const [column, value] of [
    ["payment_reference", txn.reference],
    ["reference", txn.reference],
    ...(metadataOrderId ? [["id", metadataOrderId] as const] : []),
  ] as const) {
    const { data } = await supabase
      .from("orders")
      .select("id, reference, total_ngn, payment_status")
      .eq(column, value)
      .maybeSingle();
    if (data) {
      order = data as Record<string, unknown>;
      break;
    }
  }
  if (!order) return { outcome: "rejected", reason: "Order not found" };

  const orderReference = String(order.reference);
  // Faisal may toggle "customer bears the fee" in Paystack, in which
  // case the amount paid is the order total PLUS Paystack's fee.
  // Accept anything at or above the order total and record the
  // difference as the fee; underpayment is still rejected.
  const expectedKobo = Number(order.total_ngn) * 100;
  if (txn.amount < expectedKobo) {
    console.error("Paystack underpayment for order", orderReference);
    return { outcome: "rejected", reason: "Amount is less than the order total" };
  }
  const feeNgn = Math.round((txn.amount - expectedKobo) / 100);
  if (order.payment_status === "confirmed") {
    await consumeOneTimeCode(supabase, order.id as string);
    return { outcome: "already_confirmed", orderReference };
  }
  if (order.payment_status === "refunded") {
    return { outcome: "rejected", reason: "Order was refunded" };
  }

  const now = new Date().toISOString();
  const patch: Record<string, unknown> = {
    payment_status: "confirmed",
    paid_at: txn.paid_at ?? now,
    payment_reference: txn.reference,
    payment_method: "paystack",
    payment_amount_ngn: Math.round(txn.amount / 100),
    payment_fee_ngn: feeNgn,
    payment_rejected_reason: null,
    updated_at: now,
  };
  // Conditional update: only the first confirmer wins the row.
  let update = await supabase
    .from("orders")
    .update(patch)
    .eq("id", order.id as string)
    .in("payment_status", ["awaiting_receipt", "receipt_uploaded", "rejected"])
    .select("id");
  if (
    update.error &&
    /payment_method|payment_amount_ngn|payment_fee_ngn/.test(update.error.message ?? "")
  ) {
    // supabase/paystack.sql / one-time-codes.sql not run yet -
    // confirm without the optional columns.
    delete patch.payment_method;
    delete patch.payment_amount_ngn;
    delete patch.payment_fee_ngn;
    update = await supabase
      .from("orders")
      .update(patch)
      .eq("id", order.id as string)
      .in("payment_status", ["awaiting_receipt", "receipt_uploaded", "rejected"])
      .select("id");
  }
  if (update.error) {
    console.error("Paystack confirm update failed:", update.error.code);
    return { outcome: "rejected", reason: "Could not confirm order" };
  }
  if (!update.data || update.data.length === 0) {
    // Lost the race to the other confirmer; consuming is idempotent.
    await consumeOneTimeCode(supabase, order.id as string);
    return { outcome: "already_confirmed", orderReference };
  }
  // Payment is confirmed - only now is a one-time code consumed.
  await consumeOneTimeCode(supabase, order.id as string);
  return { outcome: "confirmed", orderReference };
}
