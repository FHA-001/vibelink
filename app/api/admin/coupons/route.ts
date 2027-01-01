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

/** Disable an unused code so it can never be redeemed. */
export async function PATCH(request: Request) {
  const supabase = await requireAdmin(request);
  if (!supabase) return adminNotFound();

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
  if (typeof body.id !== "string" || !UUID_RE.test(body.id) || body.action !== "disable") {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
  const { data, error } = await supabase
    .from("one_time_codes")
    .update({ status: "disabled", updated_at: new Date().toISOString() })
    .eq("id", body.id)
    .eq("status", "available")
    .select("id");
  if (error) return NextResponse.json({ error: MISSING_TABLE }, { status: 500 });
  if (!data || data.length === 0) {
    return NextResponse.json(
      { error: "Only an available code can be disabled" },
      { status: 409 },
    );
  }
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
