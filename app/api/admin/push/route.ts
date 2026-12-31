import { NextResponse } from "next/server";
import { adminNotFound, requireAdminUser } from "@/lib/admin-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { headers: { "Cache-Control": "no-store" } };

function validEndpoint(value: unknown): string | null {
  if (typeof value !== "string" || value.length === 0 || value.length > 2048) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? value : null;
  } catch {
    return null;
  }
}

function keyValue(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 && trimmed.length <= 512 ? trimmed : null;
}

/**
 * Save this admin device's push subscription. Upserts on endpoint so
 * turning alerts on again on the same browser refreshes the row
 * (and reassigns it if a different admin signed in on that device).
 */
export async function POST(request: Request) {
  const auth = await requireAdminUser(request);
  if (!auth) return adminNotFound();
  const { supabase, userId } = auth;

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400, ...NO_STORE });
  }

  const endpoint = validEndpoint(body.endpoint);
  const keys =
    body.keys && typeof body.keys === "object"
      ? (body.keys as Record<string, unknown>)
      : {};
  const p256dh = keyValue(keys.p256dh);
  const authKey = keyValue(keys.auth);
  if (!endpoint || !p256dh || !authKey) {
    return NextResponse.json(
      { error: "Invalid push subscription" },
      { status: 400, ...NO_STORE },
    );
  }

  const { error } = await supabase.from("push_subscriptions").upsert(
    {
      user_id: userId,
      endpoint,
      p256dh,
      auth: authKey,
      user_agent: request.headers.get("user-agent")?.slice(0, 512) ?? null,
    },
    { onConflict: "endpoint" },
  );
  if (error) {
    console.error("Push subscription save failed:", error.code);
    return NextResponse.json(
      { error: "Could not turn on order alerts" },
      { status: 500, ...NO_STORE },
    );
  }

  return NextResponse.json({ ok: true }, NO_STORE);
}

/** Remove this device's subscription (Turn off). Own rows only. */
export async function DELETE(request: Request) {
  const auth = await requireAdminUser(request);
  if (!auth) return adminNotFound();
  const { supabase, userId } = auth;

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400, ...NO_STORE });
  }

  const endpoint = validEndpoint(body.endpoint);
  if (!endpoint) {
    return NextResponse.json(
      { error: "Invalid push subscription" },
      { status: 400, ...NO_STORE },
    );
  }

  const { error } = await supabase
    .from("push_subscriptions")
    .delete()
    .eq("endpoint", endpoint)
    .eq("user_id", userId);
  if (error) {
    console.error("Push subscription delete failed:", error.code);
    return NextResponse.json(
      { error: "Could not turn off order alerts" },
      { status: 500, ...NO_STORE },
    );
  }

  return NextResponse.json({ ok: true }, NO_STORE);
}
