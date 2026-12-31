import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";

// Same pattern as app/api/waitlist/route.ts: origin check, Turnstile,
// honeypot trap field, service-role insert, duplicates answered with ok.
const MAX_BODY_CHARS = 6000;
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

type Payload = {
  fullName?: unknown;
  businessName?: unknown;
  email?: unknown;
  phone?: unknown;
  promotionMethod?: unknown;
  socialLinks?: unknown;
  acceptedTerms?: unknown;
  token?: unknown;
  company?: unknown; // hidden trap field: real people never fill it in
};

function fail(error: string, status: number) {
  return NextResponse.json({ error }, { status });
}

function text(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

async function verifyTurnstile(token: string, secret: string): Promise<boolean> {
  try {
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ secret, response: token }),
      cache: "no-store",
    });
    if (!res.ok) return false;
    const data = (await res.json()) as { success?: boolean };
    return data.success === true;
  } catch {
    return false;
  }
}

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (origin) {
    let originHost = "";
    try {
      originHost = new URL(origin).host;
    } catch {
      // unreadable origin: treated as a mismatch below
    }
    if (!host || originHost !== host) {
      return fail("Request not allowed", 403);
    }
  }

  const secret = process.env.TURNSTILE_SECRET_KEY;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret || !supabaseUrl || !serviceKey) {
    console.error("Partner application route is missing a server setting");
    return fail("Partner applications are not available right now", 503);
  }

  let raw = "";
  try {
    raw = await request.text();
  } catch {
    return fail("Invalid request", 400);
  }
  if (raw.length > MAX_BODY_CHARS) {
    return fail("Request is too large", 413);
  }

  let body: Payload;
  try {
    body = JSON.parse(raw) as Payload;
  } catch {
    return fail("Invalid request", 400);
  }

  // Bots fill every field. Pretend it worked, and save nothing.
  if (typeof body.company === "string" && body.company.trim() !== "") {
    return NextResponse.json({ ok: true });
  }

  const fullName = text(body.fullName, 120);
  const businessName = text(body.businessName, 160);
  const email = text(body.email, 254).toLowerCase();
  const phone = text(body.phone, 32);
  const promotionMethod = text(body.promotionMethod, 2000);
  const socialLinks = text(body.socialLinks, 1000);
  const token = typeof body.token === "string" ? body.token : "";

  if (!token) return fail("Please complete the security check", 400);
  if (!fullName) return fail("Please enter your full name", 400);
  if (!email || !EMAIL_RE.test(email)) {
    return fail("Please enter a valid email address", 400);
  }
  if (phone.length < 5) return fail("Please enter a valid phone number", 400);
  if (!promotionMethod) {
    return fail("Tell us how you plan to promote VibeLink", 400);
  }
  if (body.acceptedTerms !== true) {
    return fail("Please accept the partner terms to apply", 400);
  }

  const passed = await verifyTurnstile(token, secret);
  if (!passed) {
    return fail("Security check failed. Please try again.", 400);
  }

  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Duplicate handling: an open application from this email already
  // exists. Say "ok" anyway so the form never reveals who has applied.
  const { data: existing } = await supabase
    .from("partner_applications")
    .select("id")
    .eq("email", email)
    .eq("status", "new")
    .limit(1);
  if (existing && existing.length > 0) {
    return NextResponse.json({ ok: true });
  }

  const { error } = await supabase.from("partner_applications").insert({
    full_name: fullName,
    business_name: businessName || null,
    email,
    phone,
    promotion_method: promotionMethod,
    social_links: socialLinks || null,
    accepted_terms_at: new Date().toISOString(),
  });

  if (error) {
    console.error("Partner application save failed:", error.code);
    return fail("Unable to send your application. Please try again.", 400);
  }

  return NextResponse.json({ ok: true });
}
