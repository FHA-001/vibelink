import { NextResponse } from "next/server";
import { requireAdmin, adminNotFound } from "@/lib/admin-server";
import { UUID_RE, optionalText } from "@/lib/orders-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CODE_RE = /^[A-Z0-9][A-Z0-9-]{1,30}[A-Z0-9]$/;
const RESERVED_CODES = new Set(["VIBELINK", "ADMIN", "TEST", "FREE", "DISCOUNT"]);

function generateCode(): string {
  const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  let suffix = "";
  for (let i = 0; i < 6; i++) {
    suffix += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return `VL-${suffix}`;
}

const MISSING_TABLE =
  "One-time codes table not found. Run supabase/one-time-codes.sql in Supabase first.";

/** List one-time codes, newest first. */
export async function GET(request: Request) {
  const supabase = await requireAdmin(request);
  if (!supabase) return adminNotFound();

  const { data, error } = await supabase
    .from("one_time_codes")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) {
    return NextResponse.json(
      { codes: [], setupNeeded: true, error: MISSING_TABLE },
      { headers: { "Cache-Control": "no-store" } },
    );
  }
  return NextResponse.json(
    { codes: data ?? [] },
    { headers: { "Cache-Control": "no-store" } },
  );
}

/**
 * Create a one-time code. Body: { code?, discountPercent, note?,
 * expiresAt? }. Blank code auto-generates VL-XXXXXX. The code is
 * consumed only when an order using it has payment confirmed.
 */
export async function POST(request: Request) {
  const supabase = await requireAdmin(request);
  if (!supabase) return adminNotFound();

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const discountPercent = body.discountPercent;
  if (
    typeof discountPercent !== "number" ||
    !Number.isInteger(discountPercent) ||
    discountPercent < 1 ||
    discountPercent > 50
  ) {
    return NextResponse.json(
      { error: "Discount must be a whole percent between 1 and 50" },
      { status: 400 },
    );
  }
  const note = optionalText(body.note, 300);
  let expiresAt: string | null = null;
  if (body.expiresAt) {
    const parsed = new Date(String(body.expiresAt));
    if (Number.isNaN(parsed.getTime()) || parsed.getTime() <= Date.now()) {
      return NextResponse.json({ error: "Expiry must be in the future" }, { status: 400 });
    }
    expiresAt = parsed.toISOString();
  }

  let code = optionalText(body.code, 32)?.toUpperCase().replace(/\s+/g, "-") ?? null;
  if (code && (!CODE_RE.test(code) || RESERVED_CODES.has(code))) {
    return NextResponse.json({ error: "That code format is not allowed" }, { status: 400 });
  }

  for (let attempt = 0; attempt < 5; attempt++) {
    if (!code) code = generateCode();
    // A one-time code must never shadow a partner referral code.
    const { data: partnerClash } = await supabase
      .from("partners")
      .select("id")
      .eq("code", code)
      .maybeSingle();
    if (partnerClash) {
      return NextResponse.json(
        { error: "That code is already a partner referral code" },
        { status: 409 },
      );
    }
    const { data, error } = await supabase
      .from("one_time_codes")
      .insert({
        code,
        discount_percent: discountPercent,
        note,
        expires_at: expiresAt,
        status: "available",
      })
      .select("*")
      .single();
    if (!error) {
      return NextResponse.json(
        { code: data },
        { status: 201, headers: { "Cache-Control": "no-store" } },
      );
    }
    if (error.code === "23505" && !body.code) {
      code = null; // generated clash, try another
      continue;
    }
    if (error.code === "23505") {
      return NextResponse.json({ error: "That code already exists" }, { status: 409 });
    }
    console.error("One-time code create failed:", error.code);
    return NextResponse.json({ error: MISSING_TABLE }, { status: 500 });
  }
  return NextResponse.json({ error: "Could not generate a unique code" }, { status: 500 });
}

/**
 * Manage an existing code. Body: { id, action, ... } where action is
 * "disable" | "enable" | "edit" | "delete".
 *
 * Rules: a consumed (Used) code is history - never edited or deleted.
 * A reserved code is holding a priced order, so its code text and
 * discount are locked (only note/expiry may change); it cannot be
 * deleted or disabled until the order resolves and releases it.
 * Edited codes must stay unique against partner codes and other
 * one-time codes.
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
  const action = body.action;
  if (
    typeof body.id !== "string" ||
    !UUID_RE.test(body.id) ||
    !["disable", "enable", "edit", "delete"].includes(String(action))
  ) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const { data: existing, error: lookupError } = await supabase
    .from("one_time_codes")
    .select("*")
    .eq("id", body.id)
    .maybeSingle();
  if (lookupError) return NextResponse.json({ error: MISSING_TABLE }, { status: 500 });
  if (!existing) return NextResponse.json({ error: "Code not found" }, { status: 404 });
  if (existing.status === "consumed") {
    return NextResponse.json(
      { error: "A used code is history and cannot be changed or deleted" },
      { status: 409 },
    );
  }

  const now = new Date().toISOString();
  const conflict = (error: string) => NextResponse.json({ error }, { status: 409 });

  if (action === "delete") {
    if (existing.status === "reserved") {
      return conflict("This code is reserved by an unpaid order. Cancel or resolve that order first");
    }
    const { data, error } = await supabase
      .from("one_time_codes")
      .delete()
      .eq("id", body.id)
      .in("status", ["available", "disabled"])
      .select("id");
    if (error) return NextResponse.json({ error: MISSING_TABLE }, { status: 500 });
    if (!data?.length) return conflict("This code can no longer be deleted");
    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  }

  if (action === "disable" || action === "enable") {
    const from = action === "disable" ? "available" : "disabled";
    if (existing.status !== from) {
      return conflict(
        action === "disable"
          ? "Only an available code can be disabled"
          : "Only a disabled code can be re-enabled",
      );
    }
    const { data, error } = await supabase
      .from("one_time_codes")
      .update({ status: action === "disable" ? "disabled" : "available", updated_at: now })
      .eq("id", body.id)
      .eq("status", from)
      .select("*");
    if (error) return NextResponse.json({ error: MISSING_TABLE }, { status: 500 });
    if (!data?.length) return conflict("Code status changed - refresh and try again");
    return NextResponse.json({ ok: true, code: data[0] }, { headers: { "Cache-Control": "no-store" } });
  }

  // action === "edit": code text, discount %, expiry, note.
  const reserved = existing.status === "reserved";
  const code = optionalText(body.code, 32)?.toUpperCase().replace(/\s+/g, "-") ?? null;
  if (!code || !CODE_RE.test(code) || RESERVED_CODES.has(code)) {
    return NextResponse.json({ error: "That code format is not allowed" }, { status: 400 });
  }
  const discountPercent = body.discountPercent;
  if (
    typeof discountPercent !== "number" ||
    !Number.isInteger(discountPercent) ||
    discountPercent < 1 ||
    discountPercent > 50
  ) {
    return NextResponse.json(
      { error: "Discount must be a whole percent between 1 and 50" },
      { status: 400 },
    );
  }
  if (reserved && (code !== existing.code || discountPercent !== existing.discount_percent)) {
    return conflict(
      "This code is reserved by an unpaid order, so its code and discount are locked. You can still change the note and expiry",
    );
  }
  const note = optionalText(body.note, 300);
  let expiresAt: string | null = null;
  if (body.expiresAt) {
    const parsed = new Date(String(body.expiresAt));
    if (Number.isNaN(parsed.getTime())) {
      return NextResponse.json({ error: "Expiry date is not valid" }, { status: 400 });
    }
    // Allow keeping an already-past expiry unchanged; a new date must be future.
    const unchanged =
      existing.expires_at &&
      new Date(existing.expires_at).toISOString().slice(0, 10) ===
        parsed.toISOString().slice(0, 10);
    if (parsed.getTime() <= Date.now() && !unchanged) {
      return NextResponse.json({ error: "Expiry must be in the future" }, { status: 400 });
    }
    expiresAt = unchanged ? existing.expires_at : parsed.toISOString();
  }

  if (code !== existing.code) {
    const { data: partnerClash } = await supabase
      .from("partners")
      .select("id")
      .eq("code", code)
      .maybeSingle();
    if (partnerClash) return conflict("That code is already a partner referral code");
    const { data: codeClash } = await supabase
      .from("one_time_codes")
      .select("id")
      .eq("code", code)
      .neq("id", body.id)
      .maybeSingle();
    if (codeClash) return conflict("That code already exists");
  }

  const { data, error } = await supabase
    .from("one_time_codes")
    .update({
      code,
      discount_percent: discountPercent,
      note,
      expires_at: expiresAt,
      updated_at: now,
    })
    .eq("id", body.id)
    .in("status", ["available", "reserved", "disabled"])
    .select("*");
  if (error) {
    if (error.code === "23505") return conflict("That code already exists");
    return NextResponse.json({ error: MISSING_TABLE }, { status: 500 });
  }
  if (!data?.length) return conflict("Code status changed - refresh and try again");
  return NextResponse.json({ ok: true, code: data[0] }, { headers: { "Cache-Control": "no-store" } });
}
