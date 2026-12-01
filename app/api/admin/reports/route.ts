import { NextResponse } from "next/server";
import { requireAdmin, adminNotFound } from "@/lib/admin-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const STATUSES = ["pending", "reviewed", "resolved", "dismissed"];
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(request: Request) {
  const supabase = await requireAdmin(request);
  if (!supabase) return adminNotFound();

  const { data: reports, error } = await supabase
    .from("profile_reports")
    .select("id, reporter_id, reported_user_id, reason, details, status, created_at")
    .order("created_at", { ascending: false })
    .limit(1000);
  if (error) {
    console.error("Admin reports load failed:", error.code);
    return NextResponse.json({ error: "Could not load reports" }, { status: 500 });
  }

  const rows = reports ?? [];
  const userIds = Array.from(
    new Set(
      rows.flatMap((r) => [r.reporter_id, r.reported_user_id]).filter((id): id is string => !!id)
    )
  );

  // Names and usernames only. Emails are not needed to review a report.
  const profileMap = new Map<string, { name: string | null; username: string | null }>();
  if (userIds.length > 0) {
    const { data: profiles } = await supabase
      .from("profiles")
      .select("id, full_name, username")
      .in("id", userIds);
    (profiles ?? []).forEach((p) =>
      profileMap.set(p.id, { name: p.full_name, username: p.username })
    );
  }

  const result = rows.map((r) => ({
    id: r.id as string,
    reason: r.reason as string,
    details: (r.details as string | null) ?? null,
    status: (r.status as string) ?? "pending",
    createdAt: r.created_at as string,
    reporter: profileMap.get(r.reporter_id) ?? { name: null, username: null },
    reported: profileMap.get(r.reported_user_id) ?? { name: null, username: null },
  }));

  return NextResponse.json({ rows: result }, { headers: { "Cache-Control": "no-store" } });
}

export async function PATCH(request: Request) {
  const supabase = await requireAdmin(request);
  if (!supabase) return adminNotFound();

  let body: { id?: unknown; status?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const id = typeof body.id === "string" ? body.id : "";
  if (!UUID_RE.test(id)) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
  if (typeof body.status !== "string" || !STATUSES.includes(body.status)) {
    return NextResponse.json({ error: "Invalid status" }, { status: 400 });
  }

  const { data, error } = await supabase
    .from("profile_reports")
    .update({ status: body.status })
    .eq("id", id)
    .select("id");

  if (error) {
    console.error("Admin report update failed:", error.code);
    return NextResponse.json({ error: "Could not save" }, { status: 500 });
  }
  if (!data || data.length === 0) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  return NextResponse.json({ ok: true });
}