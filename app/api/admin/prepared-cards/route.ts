import { NextResponse } from "next/server";
import { requireAdmin, adminNotFound } from "@/lib/admin-server";
import { cardDesignToJson } from "@/lib/prepared-cards";
import type { CardDesign } from "@/lib/card-design";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const USERNAME_RE = /^[a-z0-9_]{3,20}$/;
const NOTE_MAX = 500;
const NAME_MAX = 120;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function normalizeUsername(value: string): string {
  return value.trim().toLowerCase();
}

function validateUsername(username: string): string | null {
  if (!username) return "Username is required";
  if (username.length < 3) return "Username must be at least 3 characters";
  if (username.length > 20) return "Username must be 20 characters or fewer";
  if (!USERNAME_RE.test(username)) return "Username can only contain letters, numbers, and underscores";
  return null;
}

type PreparedRow = {
  id: string;
  username: string;
  full_name: string;
  email: string | null;
  note: string | null;
  design: Record<string, unknown>;
  status: string;
  claimed_by: string | null;
  claimed_at: string | null;
  created_at: string;
  updated_at: string;
};

function toSummary(row: PreparedRow, claimedUsername: string | null) {
  return {
    id: row.id,
    username: row.username,
    fullName: row.full_name,
    email: row.email,
    note: row.note,
    status: row.status,
    claimedBy: row.claimed_by,
    claimedUsername,
    createdAt: row.created_at,
  };
}

function cleanText(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const text = value.replace(/[\u0000-\u001f]/g, "").trim();
  return text ? text.slice(0, max) : null;
}

// GET /api/admin/prepared-cards             -> list
// GET /api/admin/prepared-cards?id=<uuid>    -> one card with its design
// GET /api/admin/prepared-cards?check=<name> -> availability for the designer
export async function GET(request: Request) {
  const supabase = await requireAdmin(request);
  if (!supabase) return adminNotFound();

  const params = new URL(request.url).searchParams;
  const check = params.get("check");
  const id = params.get("id");

  if (check !== null) {
    const username = normalizeUsername(check);
    if (!USERNAME_RE.test(username)) {
      return NextResponse.json({ status: "invalid" });
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("id")
      .eq("username", username)
      .maybeSingle();
    if (profile) {
      return NextResponse.json({ status: "taken" });
    }

    const { data: prepared } = await supabase
      .from("prepared_cards")
      .select("id, status, email")
      .eq("username", username)
      .maybeSingle();

    if (prepared && prepared.status === "prepared") {
      return NextResponse.json({ status: "reserved", email: prepared.email });
    }
    return NextResponse.json({ status: "available" });
  }

  if (id !== null) {
    if (!UUID_RE.test(id)) {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    }
    const { data: row, error } = await supabase
      .from("prepared_cards")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    if (error) {
      console.error("Admin prepared card load failed:", error.code);
      return NextResponse.json({ error: "Could not load the card" }, { status: 500 });
    }
    if (!row) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    let claimedUsername: string | null = null;
    if (row.claimed_by) {
      const { data: profile } = await supabase
        .from("profiles")
        .select("username")
        .eq("id", row.claimed_by)
        .maybeSingle();
      claimedUsername = profile?.username ?? null;
    }

    return NextResponse.json({
      card: { ...toSummary(row as PreparedRow, claimedUsername), design: row.design },
    });
  }

  const { data: rows, error } = await supabase
    .from("prepared_cards")
    .select("id, username, full_name, email, note, status, claimed_by, claimed_at, created_at, updated_at")
    .order("created_at", { ascending: false });
  if (error) {
    console.error("Admin prepared cards list failed:", error.code);
    return NextResponse.json({ error: "Could not load prepared cards" }, { status: 500 });
  }

  const claimedIds = [...new Set((rows ?? []).map((r) => r.claimed_by).filter(Boolean))] as string[];
  const usernameById = new Map<string, string>();
  if (claimedIds.length > 0) {
    const { data: profiles } = await supabase
      .from("profiles")
      .select("id, username")
      .in("id", claimedIds);
    for (const p of profiles ?? []) usernameById.set(p.id, p.username);
  }

  return NextResponse.json({
    rows: (rows ?? []).map((r) =>
      toSummary(r as PreparedRow, r.claimed_by ? usernameById.get(r.claimed_by) ?? null : null)
    ),
  });
}

// POST /api/admin/prepared-cards  { username, fullName, email?, note?, design }
export async function POST(request: Request) {
  const supabase = await requireAdmin(request);
  if (!supabase) return adminNotFound();

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const username = normalizeUsername(typeof body.username === "string" ? body.username : "");
  const usernameError = validateUsername(username);
  if (usernameError) {
    return NextResponse.json({ error: usernameError }, { status: 400 });
  }

  const fullName = cleanText(body.fullName, NAME_MAX);
  if (!fullName) {
    return NextResponse.json({ error: "Enter the person's name" }, { status: 400 });
  }

  const email = cleanText(body.email, 200);
  if (email && !EMAIL_RE.test(email)) {
    return NextResponse.json({ error: "That email does not look right" }, { status: 400 });
  }

  const note = cleanText(body.note, NOTE_MAX);
  const design = body.design;
  if (!design || typeof design !== "object" || Array.isArray(design)) {
    return NextResponse.json({ error: "The card design is missing" }, { status: 400 });
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("id")
    .eq("username", username)
    .maybeSingle();
  if (profile) {
    return NextResponse.json({ error: "Someone already has that username" }, { status: 409 });
  }

  const { data: existing } = await supabase
    .from("prepared_cards")
    .select("id")
    .eq("username", username)
    .maybeSingle();
  if (existing) {
    return NextResponse.json({ error: "A prepared card already uses that username" }, { status: 409 });
  }

  const { data: row, error } = await supabase
    .from("prepared_cards")
    .insert({
      username,
      full_name: fullName,
      email: email ? email.toLowerCase() : null,
      note,
      design: cardDesignToJson(design as CardDesign),
      status: "prepared",
    })
    .select("id")
    .single();

  if (error) {
    console.error("Admin prepared card create failed:", error.code);
    return NextResponse.json({ error: "Could not save the prepared card" }, { status: 500 });
  }

  return NextResponse.json({ id: row.id }, { status: 201 });
}

// PATCH /api/admin/prepared-cards  { id, note?, status?, design? }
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

  const { data: current, error: loadError } = await supabase
    .from("prepared_cards")
    .select("id, status")
    .eq("id", id)
    .maybeSingle();
  if (loadError || !current) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };

  if ("fullName" in body) {
    const fullName = cleanText(body.fullName, NAME_MAX);
    if (!fullName) {
      return NextResponse.json({ error: "Enter the person's name" }, { status: 400 });
    }
    updates.full_name = fullName;
  }

  if ("email" in body) {
    const email = cleanText(body.email, 200);
    if (email && !EMAIL_RE.test(email)) {
      return NextResponse.json({ error: "That email does not look right" }, { status: 400 });
    }
    updates.email = email ? email.toLowerCase() : null;
  }

  if ("note" in body) {
    updates.note = cleanText(body.note, NOTE_MAX);
  }

  if ("status" in body) {
    const status = body.status;
    if (status !== "prepared" && status !== "released") {
      return NextResponse.json({ error: "Status must be prepared or released" }, { status: 400 });
    }
    if (current.status === "claimed") {
      return NextResponse.json({ error: "A claimed card cannot change status" }, { status: 409 });
    }
    updates.status = status;
  }

  if ("design" in body) {
    if (current.status !== "prepared") {
      return NextResponse.json({ error: "Only a prepared card can be redesigned" }, { status: 409 });
    }
    const design = body.design;
    if (!design || typeof design !== "object" || Array.isArray(design)) {
      return NextResponse.json({ error: "The card design is missing" }, { status: 400 });
    }
    updates.design = cardDesignToJson(design as CardDesign);
  }

  const { error } = await supabase.from("prepared_cards").update(updates).eq("id", id);
  if (error) {
    console.error("Admin prepared card update failed:", error.code);
    return NextResponse.json({ error: "Could not update the prepared card" }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}

// DELETE /api/admin/prepared-cards?id=<uuid>
export async function DELETE(request: Request) {
  const supabase = await requireAdmin(request);
  if (!supabase) return adminNotFound();

  const id = new URL(request.url).searchParams.get("id") ?? "";
  if (!UUID_RE.test(id)) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const { data: current } = await supabase
    .from("prepared_cards")
    .select("status")
    .eq("id", id)
    .maybeSingle();
  if (!current) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  if (current.status === "claimed") {
    return NextResponse.json({ error: "A claimed card cannot be deleted" }, { status: 409 });
  }

  const { error } = await supabase.from("prepared_cards").delete().eq("id", id);
  if (error) {
    console.error("Admin prepared card delete failed:", error.code);
    return NextResponse.json({ error: "Could not delete the prepared card" }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
