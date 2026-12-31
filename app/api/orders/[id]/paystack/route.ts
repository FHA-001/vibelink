import { NextResponse } from "next/server";
import { UUID_RE, requireUser } from "@/lib/orders-server";
import { initializePaystackPayment, isPaystackConfigured } from "@/lib/paystack";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Start a Paystack payment for one of the customer's own unpaid
 * orders. Amount/reference/email come from the order row; the
 * browser only receives the Paystack authorization_url to redirect
 * to. Quietly unavailable when keys are not set - bank transfer
 * remains the fallback.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!isPaystackConfigured()) {
    return NextResponse.json(
      { error: "Paystack is not available right now. Please use bank transfer." },
      { status: 503 },
    );
  }
  const auth = await requireUser(request);
  if (!auth) return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  const { supabase, user } = auth;

  const { id } = await params;
  if (!UUID_RE.test(id)) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const { data: order } = await supabase
    .from("orders")
    .select("id, reference, total_ngn, contact_email, payment_status")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!order) return NextResponse.json({ error: "Order not found" }, { status: 404 });
  if (!["awaiting_receipt", "rejected"].includes(order.payment_status as string)) {
    return NextResponse.json(
      { error: "This order is not waiting for payment" },
      { status: 409 },
    );
  }

  const origin = new URL(request.url).origin;
  const result = await initializePaystackPayment(
    {
      id: order.id as string,
      reference: order.reference as string,
      total_ngn: Number(order.total_ngn),
      contact_email: (order.contact_email as string) || user.email || "",
    },
    `${origin}/orders?paystack=return`,
  );
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 502 });
  }

  // Remember which Paystack reference belongs to this order so the
  // webhook/verify can match it even on a suffixed retry.
  await supabase
    .from("orders")
    .update({ payment_reference: result.reference, updated_at: new Date().toISOString() })
    .eq("id", order.id as string);

  return NextResponse.json(
    { authorizationUrl: result.authorizationUrl, reference: result.reference },
    { headers: { "Cache-Control": "no-store" } },
  );
}
