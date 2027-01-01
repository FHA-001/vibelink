"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "@/components/ui/use-toast";
import { fetchAdminJson, sendAdminJson } from "@/lib/auth";

type OneTimeCode = {
  id: string;
  code: string;
  discount_percent: number;
  note: string | null;
  status: "available" | "reserved" | "consumed" | "disabled";
  expires_at: string | null;
  created_at: string;
};

const STATUS_LABEL: Record<OneTimeCode["status"], string> = {
  available: "Available",
  reserved: "Reserved - awaiting payment",
  consumed: "Used",
  disabled: "Disabled",
};

/**
 * Admin one-time coupon codes. A code is reserved when an order is
 * placed and only consumed when payment is confirmed, so a fake
 * receipt upload never burns it.
 */
export function OneTimeCodes() {
  const [codes, setCodes] = useState<OneTimeCode[]>([]);
  const [setupNeeded, setSetupNeeded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ code: "", discountPercent: "10", note: "", expiresAt: "" });
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState({ code: "", discountPercent: "10", note: "", expiresAt: "" });
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const load = useCallback(async () => {
    const result = await fetchAdminJson<{ codes: OneTimeCode[]; setupNeeded?: boolean }>(
      "/api/admin/coupons",
    );
    if (result.ok && result.data) {
      setCodes(result.data.codes ?? []);
      setSetupNeeded(Boolean(result.data.setupNeeded));
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchAdminJson<{ codes: OneTimeCode[]; setupNeeded?: boolean }>(
      "/api/admin/coupons",
    ).then((result) => {
      if (cancelled || !result.ok || !result.data) return;
      setCodes(result.data.codes ?? []);
      setSetupNeeded(Boolean(result.data.setupNeeded));
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const result = await sendAdminJson("/api/admin/coupons", "POST", {
      code: form.code || undefined,
      discountPercent: Number(form.discountPercent),
      note: form.note || undefined,
      expiresAt: form.expiresAt || undefined,
    });
    setBusy(false);
    if (result.ok) {
      const created = (result.data as { code?: OneTimeCode })?.code;
      toast({
        title: "One-time code created",
        description: created ? `${created.code} - ${created.discount_percent}% off, single use` : undefined,
      });
      setForm({ code: "", discountPercent: "10", note: "", expiresAt: "" });
      void load();
    } else {
      toast({
        title: "Could not create code",
        description: (result.data as { error?: string })?.error ?? "Try again",
        variant: "destructive",
      });
    }
  };

  const act = async (id: string, action: "disable" | "enable" | "delete") => {
    const result = await sendAdminJson("/api/admin/coupons", "PATCH", { id, action });
    if (result.ok) {
      setConfirmDeleteId(null);
      toast({
        title:
          action === "delete"
            ? "Code deleted"
            : action === "enable"
              ? "Code re-enabled"
              : "Code disabled",
      });
      void load();
    } else {
      toast({
        title: "Could not update code",
        description: (result.data as { error?: string })?.error ?? "Try again",
        variant: "destructive",
      });
    }
  };

  const startEdit = (c: OneTimeCode) => {
    setEditingId(c.id);
    setConfirmDeleteId(null);
    setEditForm({
      code: c.code,
      discountPercent: String(c.discount_percent),
      note: c.note ?? "",
      expiresAt: c.expires_at ? c.expires_at.slice(0, 10) : "",
    });
  };

  const saveEdit = async (e: React.FormEvent, c: OneTimeCode) => {
    e.preventDefault();
    setBusy(true);
    const result = await sendAdminJson("/api/admin/coupons", "PATCH", {
      id: c.id,
      action: "edit",
      code: editForm.code,
      discountPercent: Number(editForm.discountPercent),
      note: editForm.note || undefined,
      expiresAt: editForm.expiresAt || undefined,
    });
    setBusy(false);
    if (result.ok) {
      setEditingId(null);
      toast({ title: "Code updated", description: `${editForm.code.toUpperCase()} - ${editForm.discountPercent}% off` });
      void load();
    } else {
      toast({
        title: "Could not update code",
        description: (result.data as { error?: string })?.error ?? "Try again",
        variant: "destructive",
      });
    }
  };

  return (
    <section className="mt-10">
      <h2 className="font-heading text-xl font-semibold">One-time codes</h2>
      <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
        Single-use discount codes for one person. The code is held when they
        order and only used up when payment is confirmed - a fake receipt
        upload does not burn it. Cancelled or rejected orders release it.
      </p>
      {setupNeeded && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          Run supabase/one-time-codes.sql in Supabase first, then refresh.
        </p>
      )}
      <form
        onSubmit={create}
        className="mt-4 grid gap-4 rounded-2xl border border-border bg-card p-4 sm:grid-cols-2 sm:p-5 lg:grid-cols-5 [&>*]:min-w-0"
      >
        <div>
          <Label htmlFor="otc-code">Code (blank = auto)</Label>
          <Input
            id="otc-code"
            value={form.code}
            onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
            placeholder="VL-XXXXXX"
            className="mt-1"
          />
        </div>
        <div>
          <Label htmlFor="otc-discount">Discount %</Label>
          <Input
            id="otc-discount"
            type="number"
            min={1}
            max={50}
            required
            value={form.discountPercent}
            onChange={(e) => setForm((f) => ({ ...f, discountPercent: e.target.value }))}
            className="mt-1"
          />
        </div>
        <div>
          <Label htmlFor="otc-note">Note (who it is for)</Label>
          <Input
            id="otc-note"
            value={form.note}
            onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))}
            className="mt-1"
          />
        </div>
        <div>
          <Label htmlFor="otc-expiry">Expires (optional)</Label>
          <Input
            id="otc-expiry"
            type="date"
            value={form.expiresAt}
            onChange={(e) => setForm((f) => ({ ...f, expiresAt: e.target.value }))}
            className="mt-1"
          />
        </div>
        <div className="flex items-end">
          <Button type="submit" disabled={busy}>
            Create code
          </Button>
        </div>
      </form>

      {codes.length > 0 && (
        <ul className="mt-4 divide-y divide-border rounded-2xl border border-border bg-card">
          {codes.map((c) => (
            <li key={c.id} className="px-4 py-3 text-sm sm:px-5">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <span className="break-all font-mono font-semibold">{c.code}</span>
                <span>{c.discount_percent}% off</span>
                <span className="text-muted-foreground">{STATUS_LABEL[c.status]}</span>
                {c.note && <span className="min-w-0 break-words text-muted-foreground">{c.note}</span>}
                {c.expires_at && (
                  <span className="text-muted-foreground">
                    expires {new Date(c.expires_at).toLocaleDateString("en-NG")}
                  </span>
                )}
                {c.status !== "consumed" && (
                  <span className="ml-auto flex flex-wrap gap-2">
                    <Button type="button" variant="outline" size="sm" onClick={() => startEdit(c)}>
                      Edit
                    </Button>
                    {c.status === "available" && (
                      <Button type="button" variant="outline" size="sm" onClick={() => void act(c.id, "disable")}>
                        Disable
                      </Button>
                    )}
                    {c.status === "disabled" && (
                      <Button type="button" variant="outline" size="sm" onClick={() => void act(c.id, "enable")}>
                        Re-enable
                      </Button>
                    )}
                    {c.status !== "reserved" &&
                      (confirmDeleteId === c.id ? (
                        <>
                          <Button type="button" variant="destructive" size="sm" onClick={() => void act(c.id, "delete")}>
                            Confirm delete
                          </Button>
                          <Button type="button" variant="ghost" size="sm" onClick={() => setConfirmDeleteId(null)}>
                            Keep
                          </Button>
                        </>
                      ) : (
                        <Button type="button" variant="outline" size="sm" onClick={() => setConfirmDeleteId(c.id)}>
                          Delete
                        </Button>
                      ))}
                  </span>
                )}
              </div>

              {editingId === c.id && (
                <form
                  onSubmit={(e) => void saveEdit(e, c)}
                  className="mt-3 grid gap-3 rounded-xl border border-border bg-background p-4 sm:grid-cols-2 lg:grid-cols-5 [&>*]:min-w-0"
                >
                  {c.status === "reserved" && (
                    <p role="alert" className="text-sm text-gold sm:col-span-2 lg:col-span-5">
                      This code is reserved by an unpaid order, so the code and discount are
                      locked until that order is paid, cancelled or rejected. You can change
                      the note and expiry.
                    </p>
                  )}
                  <div>
                    <Label htmlFor={`otc-edit-code-${c.id}`}>Code</Label>
                    <Input
                      id={`otc-edit-code-${c.id}`}
                      value={editForm.code}
                      disabled={c.status === "reserved"}
                      onChange={(e) => setEditForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
                      className="mt-1"
                    />
                  </div>
                  <div>
                    <Label htmlFor={`otc-edit-discount-${c.id}`}>Discount %</Label>
                    <Input
                      id={`otc-edit-discount-${c.id}`}
                      type="number"
                      min={1}
                      max={50}
                      required
                      disabled={c.status === "reserved"}
                      value={editForm.discountPercent}
                      onChange={(e) => setEditForm((f) => ({ ...f, discountPercent: e.target.value }))}
                      className="mt-1"
                    />
                  </div>
                  <div>
                    <Label htmlFor={`otc-edit-note-${c.id}`}>Note (who it is for)</Label>
                    <Input
                      id={`otc-edit-note-${c.id}`}
                      value={editForm.note}
                      onChange={(e) => setEditForm((f) => ({ ...f, note: e.target.value }))}
                      className="mt-1"
                    />
                  </div>
                  <div>
                    <Label htmlFor={`otc-edit-expiry-${c.id}`}>Expires (blank = none)</Label>
                    <Input
                      id={`otc-edit-expiry-${c.id}`}
                      type="date"
                      value={editForm.expiresAt}
                      onChange={(e) => setEditForm((f) => ({ ...f, expiresAt: e.target.value }))}
                      className="mt-1"
                    />
                  </div>
                  <div className="flex flex-wrap items-end gap-2">
                    <Button type="submit" size="sm" disabled={busy}>
                      Save changes
                    </Button>
                    <Button type="button" variant="ghost" size="sm" onClick={() => setEditingId(null)}>
                      Cancel
                    </Button>
                  </div>
                </form>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
