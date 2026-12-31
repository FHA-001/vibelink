import { NextResponse } from "next/server";
import { adminNotFound, requireAdminUser } from "@/lib/admin-server";
import { isPushConfigured, sendTestNotification } from "@/lib/notify";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Send a test alert to the calling admin's own subscribed devices.
 * configured=false means the VAPID env vars are not set on the
 * server yet; reached=0 with configured=true means this admin has
 * no live subscription (or the push service rejected it).
 */
export async function POST(request: Request) {
  const auth = await requireAdminUser(request);
  if (!auth) return adminNotFound();

  const result = await sendTestNotification(auth.userId);
  return NextResponse.json(
    { reached: result.reached, configured: result.configured && isPushConfigured() },
    { headers: { "Cache-Control": "no-store" } },
  );
}
