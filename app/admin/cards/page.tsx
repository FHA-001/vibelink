"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Download, Eye, Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "@/components/ui/use-toast";
import { AdminShell } from "@/components/admin/admin-shell";
import { renderDesign } from "@/components/cards/cards-assets";
import { LAYOUT_LABELS, type CardDesign, type CardLayout } from "@/lib/card-design";
import { fetchAdminJson } from "@/lib/auth";

type CardRow = {
  userId: string;
  username: string | null;
  fullName: string | null;
  tier: string;
  layout: string;
  font: string;
  bgColor: string;
  accent: string;
  displayName: string;
  title: string;
  company: string;
  hasLogo: boolean;
  updatedAt: string;
};

type ListResponse = { rows: CardRow[] };

type DetailResponse = {
  design: CardDesign;
  username: string;
  fullName: string | null;
  email: string | null;
};

type TierFilter = "all" | "essential" | "premium";

const PAGE_SIZE = 20;

const selectClass =
  "h-10 rounded-xl border border-input bg-card px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary";

function layoutLabel(layout: string): string {
  return LAYOUT_LABELS[layout as CardLayout] ?? layout;
}

function downloadCanvas(canvas: HTMLCanvasElement, filename: string) {
  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, "image/png");
}

// Saves the front, then the back a moment later (browsers can block two downloads at once)
function downloadBoth(front: HTMLCanvasElement, back: HTMLCanvasElement, username: string) {
  downloadCanvas(front, `vibelink-card-${username}-front.png`);
  setTimeout(() => downloadCanvas(back, `vibelink-card-${username}-back.png`), 500);
}

// Puts a finished canvas on the page
function CanvasHost({ canvas, label }: { canvas: HTMLCanvasElement | null; label: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = ref.current;
    if (!host) return;
    host.replaceChildren();
    if (canvas) {
      canvas.className = "h-auto w-full rounded-xl shadow ring-1 ring-black/10";
      canvas.style.aspectRatio = "1012 / 638";
      host.appendChild(canvas);
    }
  }, [canvas]);

  return <div ref={ref} role="img" aria-label={label} />;
}

export default function AdminCardsPage() {
  const [state, setState] = useState<"loading" | "denied" | "error" | "ready">("loading");
  const [rows, setRows] = useState<CardRow[]>([]);
  const [tierFilter, setTierFilter] = useState<TierFilter>("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [busyId, setBusyId] = useState<string | null>(null);

  // The preview window
  const [openId, setOpenId] = useState<string | null>(null);
  const [previewState, setPreviewState] = useState<"idle" | "loading" | "error">("idle");
  const [detail, setDetail] = useState<DetailResponse | null>(null);
  const [rendered, setRendered] = useState<{
    front: HTMLCanvasElement;
    back: HTMLCanvasElement;
  } | null>(null);

  const load = useCallback(async () => {
    setState("loading");
    const result = await fetchAdminJson<ListResponse>("/api/admin/cards");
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

  const counts = useMemo(
    () => ({
      all: rows.length,
      essential: rows.filter((r) => r.tier === "essential").length,
      premium: rows.filter((r) => r.tier === "premium").length,
    }),
    [rows]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (tierFilter !== "all" && r.tier !== tierFilter) return false;
      if (q) {
        const haystack =
          `${r.displayName} ${r.fullName ?? ""} ${r.username ?? ""} ${r.company}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [rows, tierFilter, search]);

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
          Could not load the designs. Please try again.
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

  // Loads one full design and draws both sides of it
  const buildCard = async (userId: string) => {
    const result = await fetchAdminJson<DetailResponse>(
      `/api/admin/cards?id=${encodeURIComponent(userId)}`
    );
    if (!result.ok || !result.data) {
      throw new Error(
        result.status === 422 ? "This member has no profile yet." : "Could not load the design."
      );
    }
    const canvases = await renderDesign(result.data.design, result.data.username);
    return { detail: result.data, ...canvases };
  };

  const openPreview = async (userId: string) => {
    setOpenId(userId);
    setPreviewState("loading");
    setDetail(null);
    setRendered(null);
    try {
      const built = await buildCard(userId);
      setDetail(built.detail);
      setRendered({ front: built.front, back: built.back });
      setPreviewState("idle");
    } catch {
      setPreviewState("error");
    }
  };

  const closePreview = () => {
    setOpenId(null);
    setPreviewState("idle");
    setDetail(null);
    setRendered(null);
  };

  const quickDownload = async (row: CardRow) => {
    setBusyId(row.userId);
    try {
      const built = await buildCard(row.userId);
      downloadBoth(built.front, built.back, built.detail.username);
    } catch (error) {
      toast({
        title: "Could not make the files",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      });
    } finally {
      setBusyId(null);
    }
  };

  const tierFilters: { key: TierFilter; label: string }[] = [
    { key: "all", label: "All" },
    { key: "essential", label: "Essential" },
    { key: "premium", label: "Premium" },
  ];

  return (
    <AdminShell>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-3xl font-semibold">Card designs</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Every saved card design. Preview one, or download the front and back as print-ready PNG
            files. Check uploaded logos before you print. Only you can see this page.
          </p>
        </div>
        <Button type="button" variant="outline" onClick={load}>
          <RefreshCw aria-hidden="true" />
          Refresh
        </Button>
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-2">
        {tierFilters.map((f) => (
          <button
            key={f.key}
            type="button"
            onClick={() => {
              setTierFilter(f.key);
              setPage(1);
            }}
            aria-pressed={tierFilter === f.key}
            className={`rounded-full border px-4 py-1.5 text-sm font-medium transition-colors ${
              tierFilter === f.key
                ? "border-primary bg-primary/15 text-navy"
                : "border-border text-muted-foreground hover:text-navy"
            }`}
          >
            {f.label} ({counts[f.key]})
          </button>
        ))}
        <Input
          type="search"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          placeholder="Search name, username or company"
          aria-label="Search card designs"
          className={`w-full sm:ml-auto sm:w-72 ${selectClass}`}
        />
      </div>

      {filtered.length === 0 ? (
        <p className="mt-10 text-center text-sm text-muted-foreground">
          {rows.length === 0 ? "No card designs saved yet." : "No designs match these filters."}
        </p>
      ) : (
        <div className="mt-6 overflow-x-auto rounded-2xl border border-border bg-card">
          <table className="w-full min-w-[46rem] text-left text-sm">
            <thead className="border-b border-border text-xs uppercase text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-semibold">Member</th>
                <th className="px-4 py-3 font-semibold">Card</th>
                <th className="px-4 py-3 font-semibold">Look</th>
                <th className="px-4 py-3 font-semibold">Logo</th>
                <th className="px-4 py-3 font-semibold">Updated</th>
                <th className="px-4 py-3 font-semibold">Files</th>
              </tr>
            </thead>
            <tbody>
              {pageRows.map((r) => (
                <tr key={r.userId} className="border-b border-border last:border-b-0">
                  <td className="px-4 py-3">
                    <div className="font-medium text-navy">{r.displayName}</div>
                    <div className="text-xs">
                      {r.username ? (
                        <Link
                          href={`/u/${r.username}`}
                          className="font-medium text-gold underline underline-offset-4"
                        >
                          @{r.username}
                        </Link>
                      ) : (
                        <span className="text-muted-foreground">No profile</span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                        r.tier === "premium"
                          ? "border-primary/40 bg-primary/10 text-navy"
                          : "border-border text-muted-foreground"
                      }`}
                    >
                      {r.tier === "premium" ? "Premium" : "Essential"}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <span
                        className="inline-block size-4 rounded border border-border"
                        style={{ backgroundColor: r.bgColor }}
                        title={`Card colour ${r.bgColor}`}
                      />
                      <span
                        className="inline-block size-4 rounded border border-border"
                        style={{ backgroundColor: r.accent }}
                        title={`Accent ${r.accent}`}
                      />
                      <span className="text-muted-foreground">{layoutLabel(r.layout)}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3">{r.hasLogo ? "Yes" : "-"}</td>
                  <td className="whitespace-nowrap px-4 py-3">
                    {new Date(r.updatedAt).toLocaleDateString()}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={!r.username}
                        onClick={() => openPreview(r.userId)}
                      >
                        <Eye aria-hidden="true" />
                        Preview
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={!r.username || busyId === r.userId}
                        onClick={() => quickDownload(r)}
                      >
                        {busyId === r.userId ? (
                          <Loader2 className="animate-spin" aria-hidden="true" />
                        ) : (
                          <Download aria-hidden="true" />
                        )}
                        Download
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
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

      <Dialog open={openId !== null} onOpenChange={(open) => !open && closePreview()}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{detail ? detail.design.displayName : "Card design"}</DialogTitle>
            <DialogDescription>
              {detail
                ? `${detail.design.tier === "premium" ? "Premium" : "Essential"} card for @${detail.username}`
                : "Loading the design"}
            </DialogDescription>
          </DialogHeader>

          {previewState === "loading" && (
            <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
              <Loader2 className="size-5 animate-spin" aria-hidden="true" />
              Drawing the card
            </div>
          )}

          {previewState === "error" && (
            <p role="alert" className="py-8 text-center text-sm text-destructive">
              Could not draw this design. Close this window and try again.
            </p>
          )}

          {rendered && detail && (
            <div className="space-y-4">
              <div>
                <p className="mb-2 text-sm font-semibold text-navy">Front</p>
                <CanvasHost canvas={rendered.front} label="Front of the card" />
              </div>
              <div>
                <p className="mb-2 text-sm font-semibold text-navy">Back</p>
                <CanvasHost canvas={rendered.back} label="Back of the card" />
              </div>

              <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs text-muted-foreground">
                <dt>Name</dt>
                <dd className="text-foreground">{detail.fullName ?? "-"}</dd>
                <dt>Email</dt>
                <dd className="break-all text-foreground">
                  {detail.email ? (
                    <a href={`mailto:${detail.email}`} className="underline underline-offset-4">
                      {detail.email}
                    </a>
                  ) : (
                    "-"
                  )}
                </dd>
                <dt>Layout and font</dt>
                <dd className="text-foreground">
                  {layoutLabel(detail.design.layout)}, {detail.design.font}
                </dd>
                <dt>Logo</dt>
                <dd className="text-foreground">{detail.design.logoData ? "Uploaded" : "None"}</dd>
              </dl>

              <div className="grid gap-3 sm:grid-cols-3">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() =>
                    downloadCanvas(rendered.front, `vibelink-card-${detail.username}-front.png`)
                  }
                >
                  <Download aria-hidden="true" />
                  Front PNG
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() =>
                    downloadCanvas(rendered.back, `vibelink-card-${detail.username}-back.png`)
                  }
                >
                  <Download aria-hidden="true" />
                  Back PNG
                </Button>
                <Button
                  type="button"
                  onClick={() => downloadBoth(rendered.front, rendered.back, detail.username)}
                >
                  <Download aria-hidden="true" />
                  Both
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </AdminShell>
  );
}