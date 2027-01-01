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

  const disable = async (id: string) => {
    const result = await sendAdminJson("/api/admin/coupons", "PATCH", { id, action: "disable" });
    if (result.ok) void load();
    else {
      toast({
        title: "Could not disable code",
        description: (result.data as { error?: string })?.error,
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
        className="mt-4 grid gap-4 rounded-2xl border border-border bg-card p-5 sm:grid-cols-2 lg:grid-cols-5"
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
            <li key={c.id} className="flex flex-wrap items-center gap-3 px-5 py-3 text-sm">
              <span className="font-mono font-semibold">{c.code}</span>
              <span>{c.discount_percent}% off</span>
              <span className="text-muted-foreground">{STATUS_LABEL[c.status]}</span>
              {c.note && <span className="text-muted-foreground">{c.note}</span>}
              {c.expires_at && (
                <span className="text-muted-foreground">
                  expires {new Date(c.expires_at).toLocaleDateString("en-NG")}
                </span>
              )}
              {c.status === "available" && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="ml-auto"
                  onClick={() => void disable(c.id)}
                >
                  Disable
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
