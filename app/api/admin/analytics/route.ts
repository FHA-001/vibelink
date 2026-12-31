import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireAdmin, adminNotFound } from "@/lib/admin-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Headline analytics for the admin overview.
//
// Every metric is fetched independently and fails soft: if a table does
// not exist yet (e.g. partner-orders.sql has not been run on an
// environment) or a query errors, that metric comes back as zero with
// `available: false` instead of taking the whole overview down. The
// admin guard itself is unchanged - non-admins still get the empty 404.

type Metric = { value: number; available: boolean };

const zero = (): Metric => ({ value: 0, available: false });

async function countRows(
  supabase: SupabaseClient,
  table: string,
  filter?: { column: string; value: string }
): Promise<Metric> {
  try {
    let query = supabase.from(table).select("id", { count: "exact", head: true });
    if (filter) query = query.eq(filter.column, filter.value);
    const { count, error } = await query;
    if (error) return zero();
    return { value: count ?? 0, available: true };
  } catch {
    return zero();
  }
}

// Sum an integer-naira column, paging so totals stay correct past the
// default 1,000-row response cap.
async function sumColumn(
  supabase: SupabaseClient,
  table: string,
  column: string,
  filter: { column: string; values: string[] }
): Promise<Metric> {
  try {
    let total = 0;
    const pageSize = 1000;
    for (let from = 0; from < 100000; from += pageSize) {
      const { data, error } = await supabase
        .from(table)
        .select(column)
        .in(filter.column, filter.values)
        .order("created_at", { ascending: true })
        .range(from, from + pageSize - 1);
      if (error) return zero();
      const rows = (data ?? []) as unknown as Record<string, unknown>[];
      for (const row of rows) {
        const value = row[column];
        if (typeof value === "number" && Number.isFinite(value)) total += value;
      }
      if (rows.length < pageSize) break;
    }
    return { value: total, available: true };
  } catch {
    return zero();
  }
}

// Registered accounts, matching /api/admin/stats (auth users, not just
// profiles). Falls back to the profiles count if the auth list fails.
async function totalUsers(supabase: SupabaseClient): Promise<Metric> {
  try {
    let total = 0;
    for (let page = 1; page <= 20; page++) {
      const { data, error } = await supabase.auth.admin.listUsers({
        page,
        perPage: 1000,
      });
      if (error) throw error;
      total += data.users.length;
      if (data.users.length < 1000) break;
    }
    return { value: total, available: true };
  } catch {
    return countRows(supabase, "profiles");
  }
}

const FULFILMENT_STATUSES = [
  "pending",
  "printing",
  "packed",
  "shipped",
  "delivered",
  "cancelled",
] as const;

const PAYMENT_STATUSES = [
  "awaiting_receipt",
  "receipt_uploaded",
  "confirmed",
  "rejected",
  "refunded",
] as const;

async function ordersByStatus(
  supabase: SupabaseClient,
  column: "fulfilment_status" | "payment_status",
  statuses: readonly string[]
): Promise<{ status: string; count: number }[]> {
  const counts = await Promise.all(
    statuses.map((status) => countRows(supabase, "orders", { column, value: status }))
  );
  return statuses.map((status, i) => ({ status, count: counts[i].value }));
}

export async function GET(request: Request) {
  const supabase = await requireAdmin(request);
  if (!supabase) return adminNotFound();

  const [
    users,
    cardDesigns,
    orders,
    confirmedRevenue,
    commissionPending,
    commissionPayable,
    partners,
    activePartners,
    waitlist,
    fulfilment,
    payment,
  ] = await Promise.all([
    totalUsers(supabase),
    // card_designs is keyed by user_id (no id column), so count that.
    (async (): Promise<Metric> => {
      try {
        const { count, error } = await supabase
          .from("card_designs")
          .select("user_id", { count: "exact", head: true });
        if (error) return zero();
        return { value: count ?? 0, available: true };
      } catch {
        return zero();
      }
    })(),
    countRows(supabase, "orders"),
    sumColumn(supabase, "orders", "total_ngn", {
      column: "payment_status",
      values: ["confirmed"],
    }),
    sumColumn(supabase, "commission_ledger", "rate_ngn", {
      column: "status",
      values: ["pending"],
    }),
    sumColumn(supabase, "commission_ledger", "rate_ngn", {
      column: "status",
      values: ["payable"],
    }),
    countRows(supabase, "partners"),
    countRows(supabase, "partners", { column: "status", value: "active" }),
    countRows(supabase, "waitlist_signups"),
    ordersByStatus(supabase, "fulfilment_status", FULFILMENT_STATUSES),
    ordersByStatus(supabase, "payment_status", PAYMENT_STATUSES),
  ]);

  return NextResponse.json(
    {
      totalUsers: users.value,
      cardDesigns: cardDesigns.value,
      ordersCount: orders.value,
      // Sum of order totals whose payment the admin has confirmed.
      confirmedRevenueNgn: confirmedRevenue.value,
      // Commission still owed to partners: pending + payable ledger rows.
      commissionOwedNgn: commissionPending.value + commissionPayable.value,
      commissionPendingNgn: commissionPending.value,
      commissionPayableNgn: commissionPayable.value,
      partnersCount: partners.value,
      activePartnersCount: activePartners.value,
      waitlistCount: waitlist.value,
      ordersByFulfilmentStatus: fulfilment,
      ordersByPaymentStatus: payment,
      // False when the underlying table/query is unavailable (shown as
      // zero) so the UI can say "not set up yet" instead of implying a
      // genuine zero.
      available: {
        users: users.available,
        cardDesigns: cardDesigns.available,
        orders: orders.available,
        revenue: confirmedRevenue.available,
        commission: commissionPending.available && commissionPayable.available,
        partners: partners.available,
        waitlist: waitlist.available,
      },
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
