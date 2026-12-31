import { NextResponse, after } from "next/server";
import { sendPush } from "@/lib/notify";
import { UUID_RE, requireUser } from "@/lib/orders-server";
import {
  PAYMENT_RECEIPTS_BUCKET,
  RECEIPT_MAX_BYTES,
  RECEIPT_MIME_TYPES,
} from "@/lib/partner-orders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const EXT_BY_MIME: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
};

/**
 * Upload the bank-transfer receipt for one of the customer's own
 * orders. Stored in the private payment-receipts bucket under
 * {user_id}/{order_id}/... and the order moves to receipt_uploaded
 * for admin to confirm against the bank credit.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireUser(request);
  if (!auth) return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  const { supabase, user } = auth;

  const { id } = await params;
  if (!UUID_RE.test(id)) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const { data: order } = await supabase
    .from("orders")
    .select("id, payment_status, receipt_path")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!order) return NextResponse.json({ error: "Order not found" }, { status: 404 });
  if (!["awaiting_receipt", "rejected"].includes(order.payment_status as string)) {
    return NextResponse.json(
      { error: "This order is not waiting for a receipt" },
      { status: 409 },
    );
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "Invalid upload" }, { status: 400 });
  }
  const file = form.get("receipt");
  if (!(file instanceof File) || file.size === 0) {
    return NextResponse.json({ error: "Choose your receipt file" }, { status: 400 });
  }
  if (file.size > RECEIPT_MAX_BYTES) {
    return NextResponse.json({ error: "Receipt must be 5 MB or smaller" }, { status: 400 });
  }
  const ext = EXT_BY_MIME[file.type];
  if (!ext || !(RECEIPT_MIME_TYPES as readonly string[]).includes(file.type)) {
    return NextResponse.json(
      { error: "Receipt must be a JPG, PNG, WebP image or a PDF" },
      { status: 400 },
    );
  }

  const path = `${user.id}/${order.id}/${Date.now()}.${ext}`;
  const bytes = new Uint8Array(await file.arrayBuffer());
  const { error: uploadError } = await supabase.storage
    .from(PAYMENT_RECEIPTS_BUCKET)
    .upload(path, bytes, { contentType: file.type, upsert: false });
  if (uploadError) {
    console.error("Receipt upload failed:", uploadError.message);
    return NextResponse.json({ error: "Could not upload your receipt" }, { status: 500 });
  }

  const { data: updated, error: updateError } = await supabase
    .from("orders")
    .update({
      receipt_path: path,
      receipt_uploaded_at: new Date().toISOString(),
      payment_status: "receipt_uploaded",
      payment_rejected_reason: null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", order.id)
    .eq("user_id", user.id)
    .select("*")
    .single();
  if (updateError) {
    console.error("Receipt order update failed:", updateError.code);
    await supabase.storage.from(PAYMENT_RECEIPTS_BUCKET).remove([path]);
    return NextResponse.json({ error: "Could not save your receipt" }, { status: 500 });
  }

  // Replace any earlier receipt file so only the current one is kept.
  if (order.receipt_path && order.receipt_path !== path) {
    await supabase.storage
      .from(PAYMENT_RECEIPTS_BUCKET)
      .remove([order.receipt_path as string]);
  }

  // Alert admins after the response; never block or fail the upload.
  after(async () => {
    try {
      await sendPush({
        title: "Receipt uploaded",
        body: "A payment receipt was uploaded. Tap to view.",
        url: "/admin/orders",
        tag: "receipt-uploaded",
      });
    } catch {
      // sendPush already swallows errors; this is belt and braces.
    }
  });

  return NextResponse.json(
    { order: updated },
    { headers: { "Cache-Control": "no-store" } },
  );
}
