import { NextResponse, after } from "next/server";
import { sendPush } from "@/lib/notify";
import { requireUser, text } from "@/lib/orders-server";
import {
  confirmOrderFromPaystack,
  isPaystackConfigured,
  verifyPaystackTransaction,
} from "@/lib/paystack";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Verify a Paystack payment after the customer returns from the
 * Paystack page. The transaction is checked with Paystack directly
 * using the secret key; the browser's word is never trusted.
 * Idempotent with the webhook - second arrival is a no-op.
 */
export async function POST(request: Request) {
  if (!isPaystackConfigured()) {
    return NextResponse.json({ error: "Paystack is not available" }, { status: 503 });
  }
  const auth = await requireUser(request);
  if (!auth) return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  const { supabase, user } = auth;

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
  const reference = text(body.reference, 160);
  if (!reference) {
    return NextResponse.json({ error: "Missing payment reference" }, { status: 400 });
  }

  const txn = await verifyPaystackTransaction(reference);
  if (!txn) {
    return NextResponse.json(
      { error: "We could not verify that payment yet. Please check your orders in a moment." },
      { status: 502 },
    );
  }

  // The order must belong to the signed-in customer.
  const metadataOrderId =
    typeof txn.metadata?.order_id === "string" ? txn.metadata.order_id : null;
  const { data: owned } = await supabase
    .from("orders")
    .select("id")
    .eq("user_id", user.id)
    .or(
      `payment_reference.eq.${reference},reference.eq.${reference}` +
        (metadataOrderId ? `,id.eq.${metadataOrderId}` : ""),
    )
    .maybeSingle();
  if (!owned) return NextResponse.json({ error: "Order not found" }, { status: 404 });

  const result = await confirmOrderFromPaystack(supabase, txn);
  if (result.outcome === "rejected") {
    return NextResponse.json(
      { error: "Payment not confirmed. If you were charged, contact us with your order reference." },
      { status: 409 },
    );
  }

  if (result.outcome === "confirmed") {
    after(async () => {
      try {
        await sendPush({
          title: "Order paid with Paystack",
          body: "An order payment was confirmed automatically. Tap to view.",
          url: "/admin/orders",
          tag: "paystack-paid",
        });
      } catch {
        // sendPush already swallows errors.
      }
    });
  }

  return NextResponse.json(
    { ok: true, reference: result.orderReference },
    { headers: { "Cache-Control": "no-store" } },
  );
}
