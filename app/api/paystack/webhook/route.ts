import { NextResponse, after } from "next/server";
import { sendPush } from "@/lib/notify";
import { serviceClient } from "@/lib/orders-server";
import {
  confirmOrderFromPaystack,
  isValidPaystackSignature,
  type PaystackTransaction,
} from "@/lib/paystack";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Paystack webhook. Signature (HMAC SHA512 with the secret key)
 * is verified against the raw body before anything is trusted.
 * charge.success confirms the order idempotently; every other
 * event is acknowledged with 200 and ignored. This is the safety
 * net for customers who pay but never return to the site.
 */
export async function POST(request: Request) {
  const rawBody = await request.text();
  const signature = request.headers.get("x-paystack-signature");
  if (!isValidPaystackSignature(rawBody, signature)) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  let event: { event?: string; data?: Record<string, unknown> };
  try {
    event = JSON.parse(rawBody) as typeof event;
  } catch {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }

  if (event.event !== "charge.success" || !event.data) {
    return NextResponse.json({ ok: true });
  }

  const data = event.data;
  const txn: PaystackTransaction = {
    status: String(data.status ?? ""),
    reference: String(data.reference ?? ""),
    amount: Number(data.amount ?? 0),
    currency: String(data.currency ?? ""),
    paid_at: (data.paid_at as string | null) ?? null,
    metadata: (data.metadata as Record<string, unknown> | null) ?? null,
  };
  if (!txn.reference) return NextResponse.json({ ok: true });

  const supabase = serviceClient();
  if (!supabase) return NextResponse.json({ ok: true });

  const result = await confirmOrderFromPaystack(supabase, txn);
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

  return NextResponse.json({ ok: true });
}
