"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/use-toast";
import { AdminShell } from "@/components/admin/admin-shell";
import { fetchAdminJson, sendAdminJson } from "@/lib/auth";

type Person = { name: string | null; username: string | null };

type ReportRow = {
  id: string;
  reason: string;
  details: string | null;
  status: string;
  createdAt: string;
  reporter: Person;
  reported: Person;
};

type ReportsResponse = { rows: ReportRow[] };

const PAGE_SIZE = 25;

const STATUSES = [
  { value: "pending", label: "Pending" },
  { value: "reviewed", label: "Reviewed" },
  { value: "resolved", label: "Resolved" },
  { value: "dismissed", label: "Dismissed" },
];

const REASONS: Record<string, string> = {
  impersonation: "Impersonation",
  spam: "Spam",
  harassment: "Harassment",
  inappropriate_content: "Inappropriate content",
  other: "Other",
};

const selectClass =
  "h-10 rounded-xl border border-input bg-card px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary";

const statusLabel = (value: string) => STATUSES.find((s) => s.value === value)?.label ?? value;

function PersonLink({ person }: { person: Person }) {
  if (person.username) {
    return (
      <Link
        href={`/u/${person.username}`}
        className="font-medium text-gold underline underline-offset-4"
      >
        @{person.username}
      </Link>
    );
  }
  return <span className="text-muted-foreground">No profile</span>;
}

export default function AdminReportsPage() {
  const [state, setState] = useState<"loading" | "denied" | "error" | "ready">("loading");
  const [rows, setRows] = useState<ReportRow[]>([]);
  const [statusFilter, setStatusFilter] = useState("pending");
  const [reasonFilter, setReasonFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [savingId, setSavingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setState("loading");
    const result = await fetchAdminJson<ReportsResponse>("/api/admin/reports");
    if (result.ok && result.data) {
      setRows(result.data.rows);
      setState("ready");
    } else if (result.status === 404 || result.status === 401) {
      setState("denied");
    } else {
      setState("error");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const counts = useMemo(() => {
    const base: Record<string, number> = { all: rows.length };
    STATUSES.forEach((s) => {
      base[s.value] = rows.filter((r) => r.status === s.value).length;
    });
    return base;
  }, [rows]);

  const filtered = useMemo(
    () =>
      rows.filter((r) => {
        if (statusFilter !== "all" && r.status !== statusFilter) return false;
        if (reasonFilter !== "all" && r.reason !== reasonFilter) return false;
        return true;
      }),
    [rows, statusFilter, reasonFilter]
  );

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

  if (state === "error") {
    return (
      <AdminShell>
        <p role="alert" className="text-sm text-destructive">
          Could not load reports. Please try again.
        </p>
        <Button className="mt-4" variant="outline" onClick={load}>
          <RefreshCw aria-hidden="true" />
          Try again
        </Button>
      </AdminShell>
    );
  }

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageRows = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const changeStatus = async (id: string, status: string) => {
    setSavingId(id);
    const result = await sendAdminJson("/api/admin/reports", "PATCH", { id, status });
    setSavingId(null);

    if (!result.ok) {
      toast({
        title: "Could not save",
        description: "Please try again.",
        variant: "destructive",
      });
      return;
    }

    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, status } : r)));
  };

  const filters = [{ value: "all", label: "All" }, ...STATUSES];

  return (
    <AdminShell>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-3xl font-semibold">Reports</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Profile reports sent by members. Only you can see this page.
          </p>
        </div>
        <Button type="button" variant="outline" onClick={load}>
          <RefreshCw aria-hidden="true" />
          Refresh
        </Button>
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-2">
        {filters.map((f) => (
          <button
            key={f.value}
            type="button"
            onClick={() => {
              setStatusFilter(f.value);
              setPage(1);
            }}
            aria-pressed={statusFilter === f.value}
            className={`rounded-full border px-4 py-1.5 text-sm font-medium transition-colors ${
              statusFilter === f.value
                ? "border-primary bg-primary/15 text-navy-ink"
                : "border-border text-muted-foreground hover:text-navy-ink"
            }`}
          >
            {f.label} ({counts[f.value] ?? 0})
          </button>
        ))}
        <select
          value={reasonFilter}
          onChange={(e) => {
            setReasonFilter(e.target.value);
            setPage(1);
          }}
          aria-label="Filter by reason"
          className={`${selectClass} sm:ml-auto`}
        >
          <option value="all">All reasons</option>
          {Object.entries(REASONS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </div>

      {filtered.length === 0 ? (
        <p className="mt-10 text-center text-sm text-muted-foreground">
          {rows.length === 0 ? "No reports yet." : "No reports match these filters."}
        </p>
      ) : (
        <ul className="mt-6 space-y-3">
          {pageRows.map((r) => (
            <li key={r.id} className="rounded-2xl border border-border bg-card p-4 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="inline-flex rounded-full border border-primary/40 bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-navy-ink">
                      {REASONS[r.reason] ?? r.reason}
                    </span>
                    <span className="text-muted-foreground">
                      {new Date(r.createdAt).toLocaleString()}
                    </span>
                  </p>
                  <p className="mt-2 text-sm">
                    <span className="text-muted-foreground">Reported: </span>
                    <PersonLink person={r.reported} />
                    {r.reported.name && (
                      <span className="text-muted-foreground"> ({r.reported.name})</span>
                    )}
                  </p>
                  <p className="mt-1 text-sm">
                    <span className="text-muted-foreground">Reported by: </span>
                    <PersonLink person={r.reporter} />
                  </p>
                </div>
                <select
                  value={r.status}
                  onChange={(e) => changeStatus(r.id, e.target.value)}
                  disabled={savingId === r.id}
                  aria-label={`Status of report, currently ${statusLabel(r.status)}`}
                  className={selectClass}
                >
                  {STATUSES.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>
              {r.details && (
                <p className="mt-3 whitespace-pre-wrap break-words rounded-xl bg-muted/40 p-3 text-sm text-foreground">
                  {r.details}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}

      {totalPages > 1 && (
        <div className="mt-6 flex items-center justify-between gap-3">
          <Button
            type="button"
            variant="outline"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={currentPage <= 1}
          >
            Previous
          </Button>
          <p className="text-sm text-muted-foreground">
            Page {currentPage} of {totalPages}
          </p>
          <Button
            type="button"
            variant="outline"
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={currentPage >= totalPages}
          >
            Next
          </Button>
        </div>
      )}
    </AdminShell>
  );
}