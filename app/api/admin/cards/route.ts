import { NextResponse } from "next/server";
import { requireAdmin, adminNotFound } from "@/lib/admin-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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

    const { data: userData } = await supabase.auth.admin.getUserById(id);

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
          logoData: (row.logo_data as string | null) ?? null,
          logoX: Number(row.logo_x),
          logoY: Number(row.logo_y),
          logoScale: Number(row.logo_scale),
        },
        username: profile.username as string,
        fullName: (profile.full_name as string | null) ?? null,
        email: userData?.user?.email ?? null,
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
    };
  });

  return NextResponse.json({ rows: result }, { headers: { "Cache-Control": "no-store" } });
}