import { NextResponse } from "next/server";
import { requireAdmin, adminNotFound } from "@/lib/admin-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PRINT_STATUSES = ["new", "ready", "printed"];
const NOTE_MAX = 500;

function numberOr(value: unknown, fallback: number): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

// Without ?id= this returns the list (small rows, no logo pictures).
// With ?id=<member id> it returns the full design of one member, including the logo.
export async function GET(request: Request) {
  const supabase = await requireAdmin(request);
  if (!supabase) return adminNotFound();

  const id = new URL(request.url).searchParams.get("id");

  if (id !== null) {
    if (!UUID_RE.test(id)) {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    }

    const { data: row, error } = await supabase
      .from("card_designs")
      .select("*")
      .eq("user_id", id)
      .maybeSingle();
    if (error) {
      console.error("Admin card design load failed:", error.code);
      return NextResponse.json({ error: "Could not load the design" }, { status: 500 });
    }
    if (!row) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("username, full_name")
      .eq("id", id)
      .maybeSingle();
    if (!profile?.username) {
      // The QR code needs the username, so a design without a profile cannot be drawn
      return NextResponse.json({ error: "This member has no profile" }, { status: 422 });
    }

    const { data: adminRow } = await supabase
      .from("card_design_admin")
      .select("print_status, admin_note")
      .eq("user_id", id)
      .maybeSingle();

    const { data: userData } = await supabase.auth.admin.getUserById(id);

    const logoData = (row.logo_data as string | null) ?? null;

    return NextResponse.json(
      {
        design: {
          tier: row.tier as string,
          layout: row.layout as string,
          font: row.font as string,
          bgColor: row.bg_color as string,
          accent: row.accent_color as string,
          displayName: row.display_name as string,
          title: (row.title as string | null) ?? "",
          company: (row.company as string | null) ?? "",
          showCompany: row.show_company !== false,
          logoData,
          logoX: Number(row.logo_x),
          logoY: Number(row.logo_y),
          logoScale: Number(row.logo_scale),
          frontLogoShow: row.front_logo_show !== false,
          backLogoShow: row.back_logo_show === true && logoData !== null,
          backLogoX: numberOr(row.back_logo_x, 0.5),
          backLogoY: numberOr(row.back_logo_y, 0.4),
          backLogoScale: numberOr(row.back_logo_scale, 0.2),
        },
        username: profile.username as string,
        fullName: (profile.full_name as string | null) ?? null,
        email: userData?.user?.email ?? null,
        printStatus: (adminRow?.print_status as string | undefined) ?? "new",
        adminNote: (adminRow?.admin_note as string | undefined) ?? "",
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  const { data: designs, error } = await supabase
    .from("card_designs")
    .select(
      "user_id, tier, layout, font, bg_color, accent_color, display_name, title, company, updated_at"
    )
    .order("updated_at", { ascending: false })
    .limit(1000);
  if (error) {
    console.error("Admin card designs load failed:", error.code);
    return NextResponse.json({ error: "Could not load the designs" }, { status: 500 });
  }

  // Which designs carry a logo, without sending the pictures themselves
  const { data: withLogo } = await supabase
    .from("card_designs")
    .select("user_id")
    .not("logo_data", "is", null)
    .limit(1000);
  const logoIds = new Set((withLogo ?? []).map((r) => r.user_id as string));

  // Print status and admin notes (admin only)
  const { data: adminRows } = await supabase
    .from("card_design_admin")
    .select("user_id, print_status, admin_note")
    .limit(1000);
  const adminMap = new Map<string, { status: string; note: string }>();
  (adminRows ?? []).forEach((a) =>
    adminMap.set(a.user_id as string, {
      status: a.print_status as string,
      note: (a.admin_note as string | null) ?? "",
    })
  );

  const rows = designs ?? [];
  const userIds = Array.from(new Set(rows.map((r) => r.user_id as string)));

  const profileMap = new Map<string, { username: string | null; full_name: string | null }>();
  if (userIds.length > 0) {
    const { data: profiles } = await supabase
      .from("profiles")
      .select("id, username, full_name")
      .in("id", userIds);
    (profiles ?? []).forEach((p) =>
      profileMap.set(p.id, { username: p.username, full_name: p.full_name })
    );
  }

  const result = rows.map((r) => {
    const profile = profileMap.get(r.user_id as string);
    const admin = adminMap.get(r.user_id as string);
    return {
      userId: r.user_id as string,
      username: profile?.username ?? null,
      fullName: profile?.full_name ?? null,
      tier: r.tier as string,
      layout: r.layout as string,
      font: r.font as string,
      bgColor: r.bg_color as string,
      accent: r.accent_color as string,
      displayName: r.display_name as string,
      title: (r.title as string | null) ?? "",
      company: (r.company as string | null) ?? "",
      hasLogo: logoIds.has(r.user_id as string),
      updatedAt: r.updated_at as string,
      printStatus: admin?.status ?? "new",
      adminNote: admin?.note ?? "",
    };
  });

  return NextResponse.json({ rows: result }, { headers: { "Cache-Control": "no-store" } });
}

// Saves the print status and/or the admin note for one design
export async function PATCH(request: Request) {
  const supabase = await requireAdmin(request);
  if (!supabase) return adminNotFound();

  let body: { id?: unknown; status?: unknown; note?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const id = typeof body.id === "string" ? body.id : "";
  if (!UUID_RE.test(id)) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const update: Record<string, unknown> = {
    user_id: id,
    updated_at: new Date().toISOString(),
  };
  let hasChange = false;

  if (body.status !== undefined) {
    if (typeof body.status !== "string" || !PRINT_STATUSES.includes(body.status)) {
      return NextResponse.json({ error: "Invalid status" }, { status: 400 });
    }
    update.print_status = body.status;
    hasChange = true;
  }

  if (body.note !== undefined) {
    if (typeof body.note !== "string") {
      return NextResponse.json({ error: "Invalid note" }, { status: 400 });
    }
    const note = body.note.trim();
    if (note.length > NOTE_MAX) {
      return NextResponse.json({ error: "Note too long" }, { status: 400 });
    }
    update.admin_note = note;
    hasChange = true;
  }

  if (!hasChange) {
    return NextResponse.json({ error: "Nothing to save" }, { status: 400 });
  }

  const { data: exists } = await supabase
    .from("card_designs")
    .select("user_id")
    .eq("user_id", id)
    .maybeSingle();
  if (!exists) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const { error } = await supabase
    .from("card_design_admin")
    .upsert(update, { onConflict: "user_id" });
  if (error) {
    console.error("Admin card status save failed:", error.code);
    return NextResponse.json({ error: "Could not save" }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}