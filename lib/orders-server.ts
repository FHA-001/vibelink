import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";

// Server-only helpers for customer order routes. Checkout requires an
// account: the caller's bearer token must belong to a signed-in user,
// and all table access then goes through the service role with the
// user id checked on every query (orders tables have no direct
// anon/authenticated access - see supabase/partner-orders.sql).

export function serviceClient(): SupabaseClient | null {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceKey) {
    console.error("Order route is missing a server setting");
    return null;
  }
  return createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function requireUser(
  request: Request,
): Promise<{ supabase: SupabaseClient; user: User } | null> {
  const supabase = serviceClient();
  if (!supabase) return null;

  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) return null;

  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) return null;
  return { supabase, user: data.user };
}

export const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function text(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length > max) return null;
  return trimmed;
}

export function optionalText(value: unknown, max: number): string | null {
  if (value === undefined || value === null || value === "") return null;
  return text(value, max);
}

/** Human-friendly order reference, also the transfer narration. */
export function orderReference(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let suffix = "";
  for (let i = 0; i < 6; i++) {
    suffix += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return `VL-${suffix}`;
}
