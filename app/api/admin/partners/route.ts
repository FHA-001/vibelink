import { NextResponse } from "next/server";
import { requireAdmin, adminNotFound } from "@/lib/admin-server";
import { STANDARD_PARTNER_TERMS } from "@/lib/partner-orders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CODE_RE = /^[A-Z0-9][A-Z0-9-]{1,30}[A-Z0-9]$/;
const RESERVED_CODES = new Set(["VIBELINK", "ADMIN", "TEST", "FREE", "DISCOUNT"]);

function text(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length > max) return null;
  return trimmed;
}

function optionalText(value: unknown, max: number): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || value === "") return null;
  return text(value, max) ?? undefined;
}

function intInRange(value: unknown, min: number, max: number): number | null {
  if (typeof value !== "number" || !Number.isInteger(value)) return null;
  return value >= min && value <= max ? value : null;
}

/** Readable code base from a business or person name, e.g. "Netservices Ltd" -> "NETSERVICES". */
function codeBase(name: string): string {
  const words = name
    .toUpperCase()
    .replace(/[^A-Z0-9 ]/g, " ")
    .split(/\s+/)
    .filter((w) => w && !["LTD", "LIMITED", "PLC", "NG", "NIGERIA"].includes(w));
  let base = (words[0] ?? "PARTNER").slice(0, 12);
  if (base.length < 3) base = `${base}VIBE`.slice(0, 12);
  return base;
}

function validateCustomCode(raw: unknown): string | null {
  const code = text(raw, 32)?.toUpperCase().replace(/\s+/g, "-") ?? null;
  if (!code || !CODE_RE.test(code) || RESERVED_CODES.has(code)) return null;
  return code;
}

type Supabase = NonNullable<Awaited<ReturnType<typeof requireAdmin>>>;

/**
 * Insert a partner, generating a unique readable code when none is given.
 * Tries BASE, then BASE2, BASE3, ... and retries on a unique-violation so
 * two approvals at the same moment cannot collide.
 */
async function insertPartner(
  supabase: Supabase,
  fields: Record<string, unknown>,
  customCode: string | null,
  nameForCode: string,
) {
  if (customCode) {
    const { data, error } = await supabase
      .from("partners")
      .insert({ ...fields, code: customCode })
      .select("*")
      .single();
    if (error?.code === "23505") return { error: "That code is already in use" as const };
    if (error) return { error: "Could not create the partner" as const };
    return { partner: data };
  }

  const base = codeBase(nameForCode);
  for (let attempt = 1; attempt <= 50; attempt++) {
    const code = attempt === 1 ? base : `${base}${attempt}`;
    const { data, error } = await supabase
      .from("partners")
      .insert({ ...fields, code })
      .select("*")
      .single();
    if (!error) return { partner: data };
    if (error.code !== "23505") return { error: "Could not create the partner" as const };
    // Code taken - try the next suffix.
  }
  return { error: "Could not generate a unique code" as const };
}

export async function GET(request: Request) {
  const supabase = await requireAdmin(request);
  if (!supabase) return adminNotFound();

  const [apps, partners, ledger] = await Promise.all([
    supabase
      .from("partner_applications")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(500),
    supabase.from("partners").select("*").order("created_at", { ascending: false }).limit(500),
    supabase
      .from("commission_ledger")
      .select("partner_id, rate_ngn, status")
      .limit(20000),
  ]);

  if (apps.error || partners.error) {
    console.error("Admin partners load failed:", apps.error?.code, partners.error?.code);
    return NextResponse.json({ error: "Could not load partners" }, { status: 500 });
  }

  // Sales count + commission owed per partner (void rows never count).
  const summary = new Map<string, { sales: number; owedNgn: number; paidNgn: number }>();
  for (const row of ledger.data ?? []) {
    if (row.status === "void") continue;
    const entry = summary.get(row.partner_id) ?? { sales: 0, owedNgn: 0, paidNgn: 0 };
    entry.sales += 1;
    if (row.status === "paid") entry.paidNgn += row.rate_ngn;
    else entry.owedNgn += row.rate_ngn; // pending or payable
    summary.set(row.partner_id, entry);
  }

  return NextResponse.json(
    {
      applications: apps.data ?? [],
      partners: (partners.data ?? []).map((p) => ({
        ...p,
        sales_count: summary.get(p.id)?.sales ?? 0,
        commission_owed_ngn: summary.get(p.id)?.owedNgn ?? 0,
        commission_paid_ngn: summary.get(p.id)?.paidNgn ?? 0,
      })),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: Request) {
  const supabase = await requireAdmin(request);
  if (!supabase) return adminNotFound();

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const action = body.action;

  if (action === "approve_application" || action === "reject_application") {
    const id = typeof body.id === "string" ? body.id : "";
    if (!UUID_RE.test(id)) {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    }

    const { data: application, error: loadError } = await supabase
      .from("partner_applications")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    if (loadError) return NextResponse.json({ error: "Could not load" }, { status: 500 });
    if (!application) return NextResponse.json({ error: "Not found" }, { status: 404 });
    if (application.status !== "new") {
      return NextResponse.json(
        { error: `This application is already ${application.status}` },
        { status: 409 },
      );
    }

    if (action === "reject_application") {
      const note = optionalText(body.adminNote, 1000);
      const { error } = await supabase
        .from("partner_applications")
        .update({
          status: "rejected",
          ...(note !== undefined ? { admin_note: note } : {}),
          updated_at: new Date().toISOString(),
        })
        .eq("id", id)
        .eq("status", "new");
      if (error) return NextResponse.json({ error: "Could not save" }, { status: 500 });
      return NextResponse.json({ ok: true });
    }

    const customCode = body.code ? validateCustomCode(body.code) : null;
    if (body.code && !customCode) {
      return NextResponse.json(
        { error: "Code must be 3-32 letters, numbers or hyphens" },
        { status: 400 },
      );
    }

    const result = await insertPartner(
      supabase,
      {
        application_id: application.id,
        full_name: application.full_name,
        business_name: application.business_name,
        email: application.email,
        phone: application.phone,
        status: "active",
        discount_percent: STANDARD_PARTNER_TERMS.discountPercent,
        commission_ngn: STANDARD_PARTNER_TERMS.commissionNgn,
        commission_tier2_ngn: STANDARD_PARTNER_TERMS.commissionTier2Ngn,
        tier2_threshold: STANDARD_PARTNER_TERMS.tier2Threshold,
      },
      customCode,
      application.business_name || application.full_name,
    );
    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: 409 });
    }

    const { error: updateError } = await supabase
      .from("partner_applications")
      .update({ status: "approved", updated_at: new Date().toISOString() })
      .eq("id", id);
    if (updateError) {
      console.error("Application status update failed:", updateError.code);
    }

    return NextResponse.json({ ok: true, partner: result.partner });
  }

  if (action === "add_partner") {
    const fullName = text(body.fullName, 120);
    const email = text(body.email, 254);
    const businessName = optionalText(body.businessName, 160);
    const phone = optionalText(body.phone, 32);
    if (!fullName || !email || !EMAIL_RE.test(email) || businessName === undefined || phone === undefined) {
      return NextResponse.json(
        { error: "Name and a valid email are required" },
        { status: 400 },
      );
    }
    if (phone !== null && phone.length < 5) {
      return NextResponse.json({ error: "Phone number looks too short" }, { status: 400 });
    }

    const customCode = body.code ? validateCustomCode(body.code) : null;
    if (body.code && !customCode) {
      return NextResponse.json(
        { error: "Code must be 3-32 letters, numbers or hyphens" },
        { status: 400 },
      );
    }

    const result = await insertPartner(
      supabase,
      {
        full_name: fullName,
        business_name: businessName,
        email,
        phone,
        status: "active",
        discount_percent: STANDARD_PARTNER_TERMS.discountPercent,
        commission_ngn: STANDARD_PARTNER_TERMS.commissionNgn,
        commission_tier2_ngn: STANDARD_PARTNER_TERMS.commissionTier2Ngn,
        tier2_threshold: STANDARD_PARTNER_TERMS.tier2Threshold,
      },
      customCode,
      businessName || fullName,
    );
    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: 409 });
    }
    return NextResponse.json({ ok: true, partner: result.partner });
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}

export async function PATCH(request: Request) {
  const supabase = await requireAdmin(request);
  if (!supabase) return adminNotFound();

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const id = typeof body.id === "string" ? body.id : "";
  if (!UUID_RE.test(id)) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const update: Record<string, unknown> = {};

  // The referral code can be changed after generation. Existing orders
  // keep the referral_code text recorded on them, so history is
  // untouched; only future checkouts use the new code.
  if (body.code !== undefined) {
    const raw = typeof body.code === "string" ? body.code.trim().toUpperCase() : "";
    if (RESERVED_CODES.has(raw)) {
      return NextResponse.json({ error: "That code is reserved" }, { status: 400 });
    }
    const code = validateCustomCode(body.code);
    if (!code) {
      return NextResponse.json(
        { error: "Code must be 3-32 letters, numbers or hyphens" },
        { status: 400 },
      );
    }
    const { data: clash, error: clashError } = await supabase
      .from("partners")
      .select("id")
      .eq("code", code)
      .neq("id", id)
      .maybeSingle();
    if (clashError) {
      return NextResponse.json({ error: "Could not check the code" }, { status: 500 });
    }
    if (clash) {
      return NextResponse.json({ error: "That code is already in use" }, { status: 409 });
    }
    update.code = code;
  }

  if (body.status !== undefined) {
    if (!["active", "suspended", "ended"].includes(body.status as string)) {
      return NextResponse.json({ error: "Invalid status" }, { status: 400 });
    }
    update.status = body.status;
  }

  const numericFields: [string, string, number, number][] = [
    ["discountPercent", "discount_percent", 0, 50],
    ["commissionNgn", "commission_ngn", 0, 100000],
    ["commissionTier2Ngn", "commission_tier2_ngn", 0, 100000],
    ["tier2Threshold", "tier2_threshold", 0, 100000],
  ];
  for (const [key, column, min, max] of numericFields) {
    if (body[key] !== undefined) {
      const value = intInRange(body[key], min, max);
      if (value === null) {
        return NextResponse.json({ error: `Invalid ${key}` }, { status: 400 });
      }
      update[column] = value;
    }
  }

  const textFields: [string, string, number][] = [
    ["bankName", "bank_name", 120],
    ["bankAccountName", "bank_account_name", 160],
    ["bankAccountNumber", "bank_account_number", 32],
    ["adminNote", "admin_note", 1000],
  ];
  for (const [key, column, max] of textFields) {
    if (body[key] !== undefined) {
      const value = optionalText(body[key], max);
      if (value === undefined) {
        return NextResponse.json({ error: `Invalid ${key}` }, { status: 400 });
      }
      update[column] = value;
    }
  }

  if (Object.keys(update).length === 0) {
    return NextResponse.json({ error: "Nothing to update" }, { status: 400 });
  }
  update.updated_at = new Date().toISOString();

  const { data, error } = await supabase
    .from("partners")
    .update(update)
    .eq("id", id)
    .select("*")
    .maybeSingle();

  if (error) {
    // Unique violation: another partner took the code between check and save.
    if (error.code === "23505") {
      return NextResponse.json({ error: "That code is already in use" }, { status: 409 });
    }
    console.error("Admin partner update failed:", error.code);
    return NextResponse.json({ error: "Could not save" }, { status: 500 });
  }
  if (!data) return NextResponse.json({ error: "Not found" }, { status: 404 });

  return NextResponse.json({ ok: true, partner: data });
}
