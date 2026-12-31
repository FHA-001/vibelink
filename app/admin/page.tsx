"use client";

import { useCallback, useEffect, useState } from "react";
import { notFound } from "next/navigation";
import {
  Banknote,
  ClipboardList,
  Handshake,
  Hourglass,
  IdCard,
  Link2,
  RefreshCw,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { AdminShell } from "@/components/admin/admin-shell";
import { fetchAdminJson } from "@/lib/auth";
import { cn } from "@/lib/utils";
import { AnimatedCounter } from "@/components/motion/animated-counter";
import { OrderAlertsCard } from "@/components/push/order-alerts-card";

type TrendPoint = { date: string; count: number };

type Stats = {
  users: {
    total: number;
    withProfile: number;
    verified: number;
    unverified: number;
    today: number;
    last7: number;
    last30: number;
  };
  profiles: { complete: number; incomplete: number };
  connections: {
    total: number;
    accepted: number;
    declined: number;
    pending: number;
    avgPerUser: number;
    last30: number;
  };
  waitlist: { nfc_card: number; vibetags: number; members: number; visitors: number };
  reports: { total: number };
  signupTrend: TrendPoint[];
  connectionTrend: TrendPoint[];
};

type StatusCount = { status: string; count: number };

type Analytics = {
  totalUsers: number;
  cardDesigns: number;
  ordersCount: number;
  confirmedRevenueNgn: number;
  commissionOwedNgn: number;
  commissionPendingNgn: number;
  commissionPayableNgn: number;
  partnersCount: number;
  activePartnersCount: number;
  waitlistCount: number;
  ordersByFulfilmentStatus: StatusCount[];
  ordersByPaymentStatus: StatusCount[];
  available: {
    users: boolean;
    cardDesigns: boolean;
    orders: boolean;
    revenue: boolean;
    commission: boolean;
    partners: boolean;
    waitlist: boolean;
  };
};

const naira = (value: number) => `₦${value.toLocaleString("en-NG")}`;
const num = (value: number) => value.toLocaleString("en-NG");

// Shared glassmorphism surface: translucent white over the shell's
// navy / teal / gold glows, hairline light border, soft deep shadow.
const glass =
  "border border-white/55 bg-white/55 shadow-lg shadow-[#182D3A]/10 backdrop-blur-xl dark:border-white/10 dark:bg-white/5 dark:shadow-black/30";

const accents = [
  "from-[#182D3A] to-[#2A4A5A]",
  "from-[#1E7A63] to-[#39A98D]",
  "from-[#C9A52B] to-[#E0BC45]",
  "from-[#39A98D] to-[#5CCBAE]",
];

function KpiCard({
  label,
  value,
  hint,
  icon: Icon,
  tileClass,
}: {
  label: string;
  value: React.ReactNode;
  hint?: string;
  icon: LucideIcon;
  tileClass: string;
}) {
  return (
    <div
      className={cn(
        glass,
        "group relative overflow-hidden rounded-3xl p-4",
        "transition-[transform,box-shadow] duration-200 motion-reduce:transition-none motion-safe:hover:-translate-y-0.5"
      )}
    >
      <div
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute -top-10 -right-10 h-28 w-28 rounded-full bg-gradient-to-br opacity-25 blur-2xl",
          tileClass
        )}
      />
      <div className="relative">
        <span
          aria-hidden="true"
          className={cn(
            "mb-3 flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br text-white shadow-md ring-1 ring-white/40",
            tileClass
          )}
        >
          <Icon className="h-5 w-5" />
        </span>
        <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
          {label}
        </p>
        <p className="mt-1 font-heading text-3xl font-semibold break-words text-navy-ink">
          {value}
        </p>
        {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
      </div>
    </div>
  );
}

function StatCard({
  label,
  value,
  hint,
  accent,
}: {
  label: string;
  value: string | number;
  hint?: string;
  accent: string;
}) {
  return (
    <div className={cn(glass, "relative overflow-hidden rounded-3xl p-4")}>
      <span
        aria-hidden="true"
        className={cn("absolute inset-x-0 top-0 h-1 bg-gradient-to-r", accent)}
      />
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <p className="mt-1 font-heading text-3xl font-semibold text-navy-ink">
        {typeof value === "number" ? <AnimatedCounter value={value} /> : value}
      </p>
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-10">
      <h2 className="mb-3 flex items-center gap-3 font-heading text-lg font-semibold">
        {title}
        <span
          aria-hidden="true"
          className="h-px flex-1 bg-gradient-to-r from-[#C9A52B]/70 via-[#39A98D]/50 to-transparent"
        />
      </h2>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">{children}</div>
    </section>
  );
}

function TrendChart({
  title,
  points,
  barClass,
}: {
  title: string;
  points: TrendPoint[];
  barClass: string;
}) {
  const max = Math.max(1, ...points.map((p) => p.count));
  const total = points.reduce((sum, p) => sum + p.count, 0);

  return (
    <section className={cn(glass, "rounded-3xl p-5")}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-heading text-base font-semibold">{title}</h2>
        <p className="text-xs text-muted-foreground">{total} in the last 30 days</p>
      </div>
      <div
        role="img"
        aria-label={`${title}: ${total} in the last 30 days`}
        className="mt-4 flex h-32 items-end gap-0.5"
      >
        {points.map((p) => (
          <div
            key={p.date}
            title={`${p.date}: ${p.count}`}
            className={cn(
              "flex-1 rounded-t-md bg-gradient-to-t",
              barClass,
              p.count === 0 ? "opacity-25" : "",
              "motion-safe:transition-[height] motion-safe:duration-500"
            )}
            style={{ height: `${Math.max(p.count > 0 ? 6 : 2, (p.count / max) * 100)}%` }}
          />
        ))}
      </div>
      <div className="mt-2 flex justify-between text-[11px] text-muted-foreground">
        <span>{points[0]?.date.slice(5)}</span>
        <span>{points[points.length - 1]?.date.slice(5)}</span>
      </div>
    </section>
  );
}

const prettyStatus = (status: string) =>
  status.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());

// Lightweight horizontal bar chart (plain CSS widths, no chart library).
function StatusBars({
  title,
  rows,
  barClass,
  emptyHint,
}: {
  title: string;
  rows: StatusCount[];
  barClass: string;
  emptyHint: string;
}) {
  const max = Math.max(1, ...rows.map((r) => r.count));
  const total = rows.reduce((sum, r) => sum + r.count, 0);

  return (
    <section className={cn(glass, "rounded-3xl p-5")}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-heading text-base font-semibold">{title}</h2>
        <p className="text-xs text-muted-foreground">{num(total)} orders</p>
      </div>
      {total === 0 ? (
        <p className="mt-4 text-sm text-muted-foreground">{emptyHint}</p>
      ) : (
        <ul className="mt-4 space-y-3">
          {rows.map((row) => (
            <li key={row.status}>
              <div className="mb-1 flex items-baseline justify-between gap-3 text-xs">
                <span className="font-medium">{prettyStatus(row.status)}</span>
                <span className="text-muted-foreground">{num(row.count)}</span>
              </div>
              <div
                role="img"
                aria-label={`${prettyStatus(row.status)}: ${row.count} orders`}
                className="h-2.5 overflow-hidden rounded-full bg-[#182D3A]/10 dark:bg-white/10"
              >
                <div
                  className={cn(
                    "h-full rounded-full bg-gradient-to-r",
                    barClass,
                    "motion-safe:transition-[width] motion-safe:duration-500"
                  )}
                  style={{ width: `${Math.max(row.count > 0 ? 3 : 0, (row.count / max) * 100)}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default function AdminOverviewPage() {
  const [state, setState] = useState<"loading" | "denied" | "error" | "ready">("loading");
  const [stats, setStats] = useState<Stats | null>(null);
  const [analytics, setAnalytics] = useState<Analytics | null>(null);

  const load = useCallback(async () => {
    // Stats stays the authority for the admin guard below; analytics is
    // best-effort so a missing orders/partners table never blanks the page.
    const [statsResult, analyticsResult] = await Promise.all([
      fetchAdminJson<Stats>("/api/admin/stats"),
      fetchAdminJson<Analytics>("/api/admin/analytics"),
    ]);
    setAnalytics(
      analyticsResult.ok && analyticsResult.data ? analyticsResult.data : null
    );
    if (statsResult.ok && statsResult.data) {
      setStats(statsResult.data);
      setState("ready");
    } else if (statsResult.status === 404 || statsResult.status === 401) {
      setState("denied");
    } else {
      setState("error");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const refresh = useCallback(() => {
    setState("loading");
    load();
  }, [load]);

  // Anyone who is not the admin sees the normal "page not found" page
  if (state === "denied") notFound();

  if (state === "loading") {
    return (
      <main className="mx-auto max-w-5xl px-4 py-24" aria-busy="true">
        <div className="skeleton h-10 w-64" aria-hidden="true" />
        <div className="skeleton mt-6 h-64 w-full" aria-hidden="true" />
      </main>
    );
  }

  if (state === "error" || !stats) {
    return (
      <AdminShell>
        <p role="alert" className="text-sm text-destructive">
          Could not load the overview. Please try again.
        </p>
        <Button className="mt-4" variant="outline" onClick={refresh}>
          <RefreshCw aria-hidden="true" />
          Try again
        </Button>
      </AdminShell>
    );
  }

  const confirmedOrders =
    analytics?.ordersByPaymentStatus.find((r) => r.status === "confirmed")?.count ?? 0;
  const notSetUp = "Not set up yet";
  const unavailable = "Analytics unavailable";

  return (
    <AdminShell>
      {/* Premium hero */}
      <div className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-[#182D3A] via-[#1E5B4C] to-[#39A98D] p-6 text-white shadow-xl shadow-[#182D3A]/30 ring-1 ring-white/25 sm:p-8">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(36rem_18rem_at_90%_-20%,rgb(201_165_43/0.45),transparent_60%),radial-gradient(28rem_16rem_at_-10%_120%,rgb(92_203_174/0.35),transparent_60%)]"
        />
        <div className="relative flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold tracking-[0.2em] text-[#E0BC45] uppercase">
              VibeLink admin
            </p>
            <h1 className="mt-1 font-heading text-3xl font-semibold text-white sm:text-4xl">
              Overview
            </h1>
            <p className="mt-2 max-w-md text-sm text-white/85">
              Live figures from your VibeLink data - members, card designs,
              orders, revenue and partners. Days are in Nigerian time.
            </p>
          </div>
          <button
            type="button"
            onClick={refresh}
            className="flex items-center gap-2 rounded-full border border-white/35 bg-white/10 px-4 py-2 text-sm font-medium text-white backdrop-blur-md transition-colors duration-200 hover:bg-white/20 motion-reduce:transition-none"
          >
            <RefreshCw aria-hidden="true" className="h-4 w-4" />
            Refresh
          </button>
        </div>
        {analytics && (
          <dl className="relative mt-6 grid grid-cols-3 gap-3 border-t border-white/20 pt-5">
            <div>
              <dt className="text-[11px] tracking-wide text-white/70 uppercase">
                Confirmed revenue
              </dt>
              <dd className="mt-0.5 font-heading text-xl font-semibold break-words sm:text-2xl">
                <AnimatedCounter value={analytics.confirmedRevenueNgn} format={(n) => naira(Math.round(n))} />
              </dd>
            </div>
            <div>
              <dt className="text-[11px] tracking-wide text-white/70 uppercase">
                Commission owed
              </dt>
              <dd className="mt-0.5 font-heading text-xl font-semibold break-words sm:text-2xl">
                <AnimatedCounter value={analytics.commissionOwedNgn} format={(n) => naira(Math.round(n))} />
              </dd>
            </div>
            <div>
              <dt className="text-[11px] tracking-wide text-white/70 uppercase">Orders</dt>
              <dd className="mt-0.5 font-heading text-xl font-semibold sm:text-2xl">
                <AnimatedCounter value={analytics.ordersCount} />
              </dd>
            </div>
          </dl>
        )}
      </div>

      {!analytics && (
        <p role="status" className={cn(glass, "mt-4 rounded-2xl px-4 py-3 text-sm")}>
          Order and partner analytics could not be loaded just now - the member
          figures below are still live. Try Refresh in a moment.
        </p>
      )}

      <div className="mt-6">
        <OrderAlertsCard />
      </div>

      {/* Headline analytics */}
      <section aria-label="Headline analytics" className="mt-6">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
          <KpiCard
            label="Total users"
            value={<AnimatedCounter value={analytics?.totalUsers ?? stats.users.total} />}
            hint={`${num(stats.users.today)} signed up today`}
            icon={Users}
            tileClass="from-[#182D3A] to-[#2A4A5A]"
          />
          <KpiCard
            label="Card designs"
            value={analytics ? <AnimatedCounter value={analytics.cardDesigns} /> : "-"}
            hint={
              !analytics
                ? unavailable
                : analytics.available.cardDesigns
                  ? `${num(stats.profiles.complete)} profiles 100% complete`
                  : notSetUp
            }
            icon={IdCard}
            tileClass="from-[#C9A52B] to-[#E0BC45]"
          />
          <KpiCard
            label="Orders"
            value={analytics ? <AnimatedCounter value={analytics.ordersCount} /> : "-"}
            hint={
              !analytics
                ? unavailable
                : analytics.available.orders
                  ? `${num(confirmedOrders)} payment confirmed`
                  : notSetUp
            }
            icon={ClipboardList}
            tileClass="from-[#1E7A63] to-[#39A98D]"
          />
          <KpiCard
            label="Confirmed revenue"
            value={analytics ? <AnimatedCounter value={analytics.confirmedRevenueNgn} format={(n) => naira(Math.round(n))} /> : "-"}
            hint={
              !analytics
                ? unavailable
                : analytics.available.revenue
                  ? "Paid orders only"
                  : notSetUp
            }
            icon={Banknote}
            tileClass="from-[#39A98D] to-[#5CCBAE]"
          />
          <KpiCard
            label="Commission owed"
            value={analytics ? <AnimatedCounter value={analytics.commissionOwedNgn} format={(n) => naira(Math.round(n))} /> : "-"}
            hint={
              !analytics
                ? unavailable
                : analytics.available.commission
                  ? `${naira(analytics.commissionPendingNgn)} pending - ${naira(analytics.commissionPayableNgn)} payable`
                  : notSetUp
            }
            icon={Wallet}
            tileClass="from-[#7A5F08] to-[#C9A52B]"
          />
          <KpiCard
            label="Partners"
            value={analytics ? <AnimatedCounter value={analytics.partnersCount} /> : "-"}
            hint={
              !analytics
                ? unavailable
                : analytics.available.partners
                  ? `${num(analytics.activePartnersCount)} active`
                  : notSetUp
            }
            icon={Handshake}
            tileClass="from-[#2A4A5A] to-[#39A98D]"
          />
          <KpiCard
            label="Waitlist"
            value={
              <AnimatedCounter
                value={
                  analytics?.waitlistCount ??
                  stats.waitlist.nfc_card + stats.waitlist.vibetags
                }
              />
            }
            hint={`${num(stats.waitlist.nfc_card)} NFC Card - ${num(stats.waitlist.vibetags)} VibeTags`}
            icon={Hourglass}
            tileClass="from-[#C9A52B] to-[#39A98D]"
          />
          <KpiCard
            label="Connections"
            value={<AnimatedCounter value={stats.connections.total} />}
            hint={`${num(stats.connections.pending)} pending requests`}
            icon={Link2}
            tileClass="from-[#182D3A] to-[#39A98D]"
          />
        </div>
      </section>

      {analytics && (
        <div className="mt-6 grid gap-4 lg:grid-cols-2">
          <StatusBars
            title="Orders by fulfilment"
            rows={analytics.ordersByFulfilmentStatus}
            barClass="from-[#1E7A63] via-[#39A98D] to-[#5CCBAE]"
            emptyHint={
              analytics.available.orders
                ? "No orders yet - they will appear here as they come in."
                : "Orders are not set up yet on this environment."
            }
          />
          <StatusBars
            title="Orders by payment"
            rows={analytics.ordersByPaymentStatus}
            barClass="from-[#7A5F08] via-[#C9A52B] to-[#E0BC45]"
            emptyHint={
              analytics.available.orders
                ? "No orders yet - payment progress will show here."
                : "Orders are not set up yet on this environment."
            }
          />
        </div>
      )}

      <Section title="Users">
        <StatCard label="Registered accounts" value={stats.users.total} hint="Everyone who signed up" accent={accents[0]} />
        <StatCard label="Signed up today" value={stats.users.today} accent={accents[1]} />
        <StatCard label="Last 7 days" value={stats.users.last7} accent={accents[2]} />
        <StatCard label="Last 30 days" value={stats.users.last30} accent={accents[3]} />
        <StatCard label="Email verified" value={stats.users.verified} accent={accents[1]} />
        <StatCard label="Not verified" value={stats.users.unverified} accent={accents[2]} />
        <StatCard label="Profiles created" value={stats.users.withProfile} accent={accents[3]} />
        <StatCard
          label="Cards 100% complete"
          value={stats.profiles.complete}
          hint={`${stats.profiles.incomplete} still incomplete`}
          accent={accents[0]}
        />
      </Section>

      <div className="mt-6">
        <TrendChart
          title="New accounts per day"
          points={stats.signupTrend}
          barClass="from-[#1E7A63] to-[#C9A52B]"
        />
      </div>

      <Section title="Connections">
        <StatCard label="Connections made" value={stats.connections.total} accent={accents[1]} />
        <StatCard label="Pending requests" value={stats.connections.pending} accent={accents[2]} />
        <StatCard label="Accepted requests" value={stats.connections.accepted} accent={accents[3]} />
        <StatCard label="Declined requests" value={stats.connections.declined} accent={accents[0]} />
        <StatCard
          label="Average per member"
          value={stats.connections.avgPerUser.toFixed(1)}
          hint="Connections per profile"
          accent={accents[2]}
        />
        <StatCard label="New in 30 days" value={stats.connections.last30} accent={accents[1]} />
      </Section>

      <div className="mt-6">
        <TrendChart
          title="New connections per day"
          points={stats.connectionTrend}
          barClass="from-[#182D3A] to-[#39A98D]"
        />
      </div>

      <Section title="Waitlist">
        <StatCard label="NFC Card" value={stats.waitlist.nfc_card} accent={accents[2]} />
        <StatCard label="VibeTags" value={stats.waitlist.vibetags} accent={accents[3]} />
        <StatCard label="From members" value={stats.waitlist.members} accent={accents[0]} />
        <StatCard label="From visitors" value={stats.waitlist.visitors} accent={accents[1]} />
      </Section>

      <Section title="Safety">
        <StatCard label="Profile reports" value={stats.reports.total} hint="All time" accent={accents[0]} />
      </Section>
    </AdminShell>
  );
}
