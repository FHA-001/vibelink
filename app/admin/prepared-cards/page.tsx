"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { notFound, useRouter } from "next/navigation";
import {
  Copy,
  Download,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  Undo2,
} from "lucide-react";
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
import { fetchAdminJson, sendAdminJson } from "@/lib/auth";
import { renderDesign } from "@/components/cards/cards-assets";
import { cardDesignFromRow, SITE_URL, type CardDesign } from "@/lib/card-design";
import type { PreparedCard, PreparedCardStatus } from "@/lib/prepared-cards";

type ListResponse = { rows: PreparedCard[] };
type DetailResponse = { card: PreparedCard & { design: Record<string, unknown> } };

type StatusFilter = "all" | PreparedCardStatus;

const STATUS_LABELS: Record<PreparedCardStatus, string> = {
  prepared: "Prepared",
  claimed: "Claimed",
  released: "Released",
};

const STATUS_STYLES: Record<PreparedCardStatus, string> = {
  prepared: "border-primary/40 bg-primary/10 text-navy",
  claimed: "border-green-600/30 bg-green-600/10 text-green-700",
  released: "border-border bg-muted text-muted-foreground",
};

function downloadCanvas(canvas: HTMLCanvasElement | null, filename: string) {
  if (!canvas) return;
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

export default function PreparedCardsPage() {
  const router = useRouter();
  const [rows, setRows] = useState<PreparedCard[] | null>(null);
  const [denied, setDenied] = useState(false);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<StatusFilter>("all");
  const [search, setSearch] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PreparedCard | null>(null);

  const load = useCallback(async () => {
    const res = await fetchAdminJson<ListResponse>("/api/admin/prepared-cards");
    if (res.status === 404) {
      setDenied(true);
      return;
    }
    if (!res.ok || !res.data) {
      setError("Could not load prepared cards. Please try again.");
      return;
    }
    setRows(res.data.rows);
    setError("");
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (rows ?? []).filter((row) => {
      if (filter !== "all" && row.status !== filter) return false;
      if (!q) return true;
      return (
        row.username.includes(q) ||
        row.fullName.toLowerCase().includes(q) ||
        (row.email ?? "").toLowerCase().includes(q) ||
        (row.note ?? "").toLowerCase().includes(q)
      );
    });
  }, [rows, filter, search]);

  const copyNfcLink = async (username: string) => {
    const url = `${SITE_URL}/u/${username}`;
    try {
      await navigator.clipboard.writeText(url);
      toast({ title: "NFC link copied", description: url });
    } catch {
      toast({ title: "Could not copy", description: url, variant: "destructive" });
    }
  };

  const changeStatus = async (row: PreparedCard, status: "prepared" | "released") => {
    setBusyId(row.id);
    const res = await sendAdminJson("/api/admin/prepared-cards", "PATCH", { id: row.id, status });
    setBusyId(null);
    if (!res.ok) {
      toast({ title: "Could not update the card", variant: "destructive" });
      return;
    }
    toast({
      title: status === "released" ? "Username released" : "Card prepared again",
      description:
        status === "released"
          ? `@${row.username} can now be registered by anyone.`
          : `@${row.username} is reserved again.`,
    });
    load();
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const id = deleteTarget.id;
    setBusyId(id);
    const res = await sendAdminJson(`/api/admin/prepared-cards?id=${id}`, "DELETE", {});
    setBusyId(null);
    setDeleteTarget(null);
    if (!res.ok) {
      toast({ title: "Could not delete the card", variant: "destructive" });
      return;
    }
    toast({ title: "Prepared card deleted" });
    load();
  };

  const downloadPngs = async (row: PreparedCard) => {
    setDownloadingId(row.id);
    try {
      const res = await fetchAdminJson<DetailResponse>(`/api/admin/prepared-cards?id=${row.id}`);
      if (!res.ok || !res.data) throw new Error("load failed");
      const design: CardDesign = cardDesignFromRow(res.data.card.design);
      const { front, back } = await renderDesign(design, row.username);
      downloadCanvas(front, `vibelink-prepared-${row.username}-front.png`);
      downloadCanvas(back, `vibelink-prepared-${row.username}-back.png`);
      toast({ title: "PNGs downloaded", description: `Front and back for @${row.username}` });
    } catch {
      toast({ title: "Could not render the card", variant: "destructive" });
    } finally {
      setDownloadingId(null);
    }
  };

  if (denied) notFound();

  return (
    <AdminShell>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-semibold">Prepared cards</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Cards designed for people who have not signed up yet. The QR code already points at their
            future profile.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={load} disabled={rows === null}>
            <RefreshCw className={rows === null ? "animate-spin" : ""} aria-hidden="true" />
            Refresh
          </Button>
          <Button onClick={() => router.push("/admin/prepared-cards/design")}>
            <Plus aria-hidden="true" />
            New prepared card
          </Button>
        </div>
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <div className="flex gap-2" role="group" aria-label="Filter by status">
          {(["all", "prepared", "claimed", "released"] as const).map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setFilter(value)}
              className={`rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors ${
                filter === value
                  ? "border-primary bg-primary/15 text-navy"
                  : "border-border text-muted-foreground hover:text-navy"
              }`}
            >
              {value === "all" ? "All" : STATUS_LABELS[value]}
            </button>
          ))}
        </div>
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search username, name, email or note"
          className="max-w-xs"
          aria-label="Search prepared cards"
        />
      </div>

      {error && (
        <p role="alert" className="mt-6 text-sm text-destructive">
          {error}
        </p>
      )}

      {rows === null && !error ? (
        <div className="mt-8 flex justify-center" aria-busy="true">
          <Loader2 className="size-8 animate-spin text-gold" aria-hidden="true" />
          <span className="sr-only">Loading prepared cards</span>
        </div>
      ) : visible.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-dashed border-border p-10 text-center">
          <p className="font-medium text-navy">No prepared cards yet</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Press New prepared card to design one for someone who has not signed up.
          </p>
        </div>
      ) : (
        <ul className="mt-6 space-y-3">
          {visible.map((row) => (
            <li
              key={row.id}
              className="rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-heading text-lg font-semibold text-navy">
                      @{row.username}
                    </span>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${STATUS_STYLES[row.status as PreparedCardStatus] ?? STATUS_STYLES.prepared}`}
                    >
                      {STATUS_LABELS[row.status as PreparedCardStatus] ?? row.status}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {row.fullName}
                    {row.email ? ` · ${row.email}` : " · no email (release to let anyone claim)"}
                  </p>
                  {row.note && <p className="mt-1 text-sm text-muted-foreground">Note: {row.note}</p>}
                  {row.status === "claimed" && row.claimedUsername && (
                    <p className="mt-1 text-sm text-green-700">
                      Claimed by @{row.claimedUsername}
                    </p>
                  )}
                  <p className="mt-1 text-xs text-muted-foreground">
                    Created {new Date(row.createdAt).toLocaleDateString()}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  {row.status === "prepared" && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => router.push(`/admin/prepared-cards/design?id=${row.id}`)}
                    >
                      <Pencil aria-hidden="true" />
                      Edit design
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => copyNfcLink(row.username)}
                  >
                    <Copy aria-hidden="true" />
                    Copy NFC link
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => downloadPngs(row)}
                    disabled={downloadingId === row.id}
                  >
                    {downloadingId === row.id ? (
                      <Loader2 className="animate-spin" aria-hidden="true" />
                    ) : (
                      <Download aria-hidden="true" />
                    )}
                    PNGs
                  </Button>
                  {row.status === "prepared" && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => changeStatus(row, "released")}
                      disabled={busyId === row.id}
                    >
                      <Undo2 aria-hidden="true" />
                      Release
                    </Button>
                  )}
                  {row.status === "released" && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => changeStatus(row, "prepared")}
                      disabled={busyId === row.id}
                    >
                      Re-prepare
                    </Button>
                  )}
                  {row.status !== "claimed" && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setDeleteTarget(row)}
                      disabled={busyId === row.id}
                      aria-label={`Delete prepared card for ${row.username}`}
                    >
                      <Trash2 aria-hidden="true" />
                    </Button>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      <Dialog open={deleteTarget !== null} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete this prepared card?</DialogTitle>
            <DialogDescription>
              @{deleteTarget?.username} will be freed for anyone to register. This cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={confirmDelete} disabled={busyId !== null}>
              {busyId ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
              Delete
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </AdminShell>
  );
}
