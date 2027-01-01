"use client";

import { Fragment, useCallback, useEffect, useState } from "react";
import { notFound } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/use-toast";
import { AdminShell } from "@/components/admin/admin-shell";
import { OneTimeCodes } from "@/components/admin/one-time-codes";
import { fetchAdminJson, sendAdminJson } from "@/lib/auth";

type Application = {
  id: string;
  full_name: string;
  business_name: string | null;
  email: string;
  phone: string;
  promotion_method: string;
  social_links: string | null;
  status: "new" | "approved" | "rejected";
  admin_note: string | null;
  created_at: string;
};

type Partner = {
  id: string;
  full_name: string;
  business_name: string | null;
  email: string;
  phone: string | null;
  code: string;
  status: "active" | "suspended" | "ended";
  discount_percent: number;
  commission_ngn: number;
  commission_tier2_ngn: number;
  tier2_threshold: number;
  bank_name: string | null;
  bank_account_name: string | null;
  bank_account_number: string | null;
  admin_note: string | null;
  sales_count: number;
  commission_owed_ngn: number;
  commission_paid_ngn: number;
  created_at: string;
};

type Data = { applications: Application[]; partners: Partner[] };

const selectClass =
  "h-10 rounded-xl border border-input bg-card px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary";

const naira = (value: number) => `₦${value.toLocaleString("en-NG")}`;

function errorText(result: { data?: unknown }, fallback: string): string {
  const data = result.data as { error?: string } | undefined;
  return data?.error ?? fallback;
}

export default function AdminPartnersPage() {
  const [state, setState] = useState<"loading" | "denied" | "error" | "ready">("loading");
  const [data, setData] = useState<Data>({ applications: [], partners: [] });
  const [appFilter, setAppFilter] = useState<"new" | "all">("new");
  const [openAppId, setOpenAppId] = useState<string | null>(null);
  const [openPartnerId, setOpenPartnerId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [addForm, setAddForm] = useState({
    fullName: "",
    businessName: "",
    email: "",
    phone: "",
    code: "",
  });
  const [editForm, setEditForm] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    const result = await fetchAdminJson<Data>("/api/admin/partners");
    if (result.ok && result.data) {
      setData(result.data);
      setState("ready");
    } else if (result.status === 404 || result.status === 401) {
      setState("denied");
    } else {
      setState("error");
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchAdminJson<Data>("/api/admin/partners").then((result) => {
      if (cancelled) return;
      if (result.ok && result.data) {
        setData(result.data);
        setState("ready");
      } else if (result.status === 404 || result.status === 401) {
        setState("denied");
      } else {
        setState("error");
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  if (state === "denied") notFound();

  if (state === "loading") {
    return (
      <main className="mx-auto max-w-5xl px-4 py-24" aria-busy="true">
        <div className="skeleton h-10 w-64" aria-hidden="true" />
        <div className="skeleton mt-6 h-64 w-full" aria-hidden="true" />
      </main>
    );
  }

  const act = async (id: string, body: Record<string, unknown>, successTitle: string) => {
    setBusyId(id);
    const result = await sendAdminJson("/api/admin/partners", "POST", body);
    setBusyId(null);
    if (!result.ok) {
      toast({
        title: "Could not save",
        description: errorText(result, "Please try again."),
        variant: "destructive",
      });
      return null;
    }
    const partner = (result.data as { partner?: Partner } | undefined)?.partner;
    toast({
      title: successTitle,
      description: partner ? `Referral code: ${partner.code}` : undefined,
    });
    await load();
    return partner ?? true;
  };

  const savePartner = async (partner: Partner) => {
    const number = (key: string, fallback: number) => {
      const value = Number(editForm[key]);
      return Number.isInteger(value) ? value : fallback;
    };
    setBusyId(partner.id);
    const result = await sendAdminJson("/api/admin/partners", "PATCH", {
      id: partner.id,
      discountPercent: number("discountPercent", partner.discount_percent),
      commissionNgn: number("commissionNgn", partner.commission_ngn),
      commissionTier2Ngn: number("commissionTier2Ngn", partner.commission_tier2_ngn),
      tier2Threshold: number("tier2Threshold", partner.tier2_threshold),
      bankName: editForm.bankName ?? partner.bank_name ?? "",
      bankAccountName: editForm.bankAccountName ?? partner.bank_account_name ?? "",
      bankAccountNumber: editForm.bankAccountNumber ?? partner.bank_account_number ?? "",
      adminNote: editForm.adminNote ?? partner.admin_note ?? "",
      code: (editForm.code ?? partner.code).trim().toUpperCase(),
    });
    setBusyId(null);
    if (!result.ok) {
      toast({
        title: "Could not save",
        description: errorText(result, "Please try again."),
        variant: "destructive",
      });
      return;
    }
    const saved = (result.data as { partner?: Partner } | undefined)?.partner;
    toast({
      title: "Partner saved",
      description: saved ? `Referral code: ${saved.code}` : undefined,
    });
    setOpenPartnerId(null);
    await load();
  };

  const setPartnerStatus = async (partner: Partner, status: Partner["status"]) => {
    setBusyId(partner.id);
    const result = await sendAdminJson("/api/admin/partners", "PATCH", {
      id: partner.id,
      status,
    });
    setBusyId(null);
    if (!result.ok) {
      toast({ title: "Could not save", variant: "destructive" });
      return;
    }
    toast({ title: status === "active" ? "Partner active" : `Partner ${status}` });
    await load();
  };

  const openEdit = (partner: Partner) => {
    setOpenPartnerId(openPartnerId === partner.id ? null : partner.id);
    setEditForm({
      discountPercent: String(partner.discount_percent),
      commissionNgn: String(partner.commission_ngn),
      commissionTier2Ngn: String(partner.commission_tier2_ngn),
      tier2Threshold: String(partner.tier2_threshold),
      bankName: partner.bank_name ?? "",
      bankAccountName: partner.bank_account_name ?? "",
      bankAccountNumber: partner.bank_account_number ?? "",
      adminNote: partner.admin_note ?? "",
      code: partner.code,
    });
  };

  const applications =
    appFilter === "new"
      ? data.applications.filter((a) => a.status === "new")
      : data.applications;
  const newCount = data.applications.filter((a) => a.status === "new").length;

  const editField = (
    label: string,
    key: string,
    type: "number" | "text" = "text",
  ) => (
    <div>
      <Label htmlFor={`edit-${key}`}>{label}</Label>
      <Input
        id={`edit-${key}`}
        type={type}
        inputMode={type === "number" ? "numeric" : undefined}
        value={editForm[key] ?? ""}
        onChange={(e) => setEditForm((f) => ({ ...f, [key]: e.target.value }))}
        className="mt-1"
      />
    </div>
  );

  return (
    <AdminShell>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-3xl font-semibold">Partners</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Referral partner applications and approved partners. Only you can see this page,
            including bank details.
          </p>
        </div>
        <Button type="button" onClick={() => setShowAdd((v) => !v)}>
          {showAdd ? "Close" : "Add partner"}
        </Button>
      </div>

      {state === "error" && (
        <p role="alert" className="mt-6 text-sm text-destructive">
          Could not load partners. If the partner tables are not in Supabase yet, run
          supabase/partner-orders.sql first.
        </p>
      )}

      {showAdd && (
        <form
          className="mt-6 grid gap-4 rounded-2xl border border-border bg-card p-5 sm:grid-cols-2"
          onSubmit={async (e) => {
            e.preventDefault();
            const done = await act(
              "add",
              { action: "add_partner", ...addForm, code: addForm.code || undefined },
              "Partner added",
            );
            if (done) {
              setAddForm({ fullName: "", businessName: "", email: "", phone: "", code: "" });
              setShowAdd(false);
            }
          }}
        >
          <div>
            <Label htmlFor="add-name">Full name</Label>
            <Input
              id="add-name"
              required
              value={addForm.fullName}
              onChange={(e) => setAddForm((f) => ({ ...f, fullName: e.target.value }))}
              className="mt-1"
            />
          </div>
          <div>
            <Label htmlFor="add-business">Business name (optional)</Label>
            <Input
              id="add-business"
              value={addForm.businessName}
              onChange={(e) => setAddForm((f) => ({ ...f, businessName: e.target.value }))}
              className="mt-1"
            />
          </div>
          <div>
            <Label htmlFor="add-email">Email</Label>
            <Input
              id="add-email"
              type="email"
              required
              value={addForm.email}
              onChange={(e) => setAddForm((f) => ({ ...f, email: e.target.value }))}
              className="mt-1"
            />
          </div>
          <div>
            <Label htmlFor="add-phone">Phone (optional)</Label>
            <Input
              id="add-phone"
              value={addForm.phone}
              onChange={(e) => setAddForm((f) => ({ ...f, phone: e.target.value }))}
              className="mt-1"
            />
          </div>
          <div>
            <Label htmlFor="add-code">Referral code (optional, auto-generated if blank)</Label>
            <Input
              id="add-code"
              value={addForm.code}
              onChange={(e) => setAddForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
              placeholder="e.g. NETSERVICES"
              className="mt-1"
            />
          </div>
          <div className="flex items-end">
            <Button type="submit" disabled={busyId === "add"}>
              Create partner
            </Button>
          </div>
        </form>
      )}

      <section className="mt-10">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="font-heading text-xl font-semibold">Applications</h2>
          <select
            value={appFilter}
            onChange={(e) => setAppFilter(e.target.value as "new" | "all")}
            aria-label="Filter applications"
            className={selectClass}
          >
            <option value="new">New ({newCount})</option>
            <option value="all">All ({data.applications.length})</option>
          </select>
        </div>

        {applications.length === 0 ? (
          <p className="mt-4 text-sm text-muted-foreground">No applications here yet.</p>
        ) : (
          <div className="mt-4 overflow-x-auto rounded-2xl border border-border bg-card">
            <table className="w-full min-w-[44rem] text-left text-sm">
              <thead className="border-b border-border text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-semibold">Applicant</th>
                  <th className="px-4 py-3 font-semibold">Contact</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Applied</th>
                  <th className="px-4 py-3 font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody>
                {applications.map((a) => (
                  <Fragment key={a.id}>
                    <tr className="border-b border-border last:border-b-0">
                      <td className="px-4 py-3">
                        <span className="font-medium">{a.full_name}</span>
                        {a.business_name && (
                          <span className="block text-muted-foreground">{a.business_name}</span>
                        )}
                      </td>
                      <td className="break-all px-4 py-3">
                        {a.email}
                        <span className="block text-muted-foreground">{a.phone}</span>
                      </td>
                      <td className="px-4 py-3 capitalize">{a.status}</td>
                      <td className="whitespace-nowrap px-4 py-3">
                        {new Date(a.created_at).toLocaleDateString()}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-2">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => setOpenAppId(openAppId === a.id ? null : a.id)}
                          >
                            {openAppId === a.id ? "Hide" : "View"}
                          </Button>
                          {a.status === "new" && (
                            <>
                              <Button
                                type="button"
                                size="sm"
                                disabled={busyId === a.id}
                                onClick={() =>
                                  act(
                                    a.id,
                                    { action: "approve_application", id: a.id },
                                    "Partner approved",
                                  )
                                }
                              >
                                Approve
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={busyId === a.id}
                                onClick={() =>
                                  act(
                                    a.id,
                                    { action: "reject_application", id: a.id },
                                    "Application rejected",
                                  )
                                }
                              >
                                Reject
                              </Button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                    {openAppId === a.id && (
                      <tr className="border-b border-border bg-muted/40">
                        <td colSpan={5} className="px-4 py-4">
                          <p className="text-xs font-semibold text-navy-ink">How they will promote</p>
                          <p className="mt-1 whitespace-pre-wrap">{a.promotion_method}</p>
                          {a.social_links && (
                            <>
                              <p className="mt-3 text-xs font-semibold text-navy-ink">Social links</p>
                              <p className="mt-1 whitespace-pre-wrap break-all">{a.social_links}</p>
                            </>
                          )}
                          {a.admin_note && (
                            <p className="mt-3 text-muted-foreground">Note: {a.admin_note}</p>
                          )}
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="mt-10">
        <h2 className="font-heading text-xl font-semibold">
          Approved partners ({data.partners.length})
        </h2>
        {data.partners.length === 0 ? (
          <p className="mt-4 text-sm text-muted-foreground">
            No partners yet. Approve an application or add one manually.
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto rounded-2xl border border-border bg-card">
            <table className="w-full min-w-[52rem] text-left text-sm">
              <thead className="border-b border-border text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-semibold">Partner</th>
                  <th className="px-4 py-3 font-semibold">Code</th>
                  <th className="px-4 py-3 font-semibold">Terms</th>
                  <th className="px-4 py-3 font-semibold">Sales</th>
                  <th className="px-4 py-3 font-semibold">Commission owed</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody>
                {data.partners.map((p) => (
                  <Fragment key={p.id}>
                    <tr className="border-b border-border last:border-b-0">
                      <td className="px-4 py-3">
                        <span className="font-medium">{p.business_name || p.full_name}</span>
                        <span className="block break-all text-muted-foreground">{p.email}</span>
                      </td>
                      <td className="px-4 py-3 font-mono font-semibold">{p.code}</td>
                      <td className="px-4 py-3">
                        {p.discount_percent}% off, {naira(p.commission_ngn)}/card,{" "}
                        {naira(p.commission_tier2_ngn)} after {p.tier2_threshold}
                      </td>
                      <td className="px-4 py-3">{p.sales_count}</td>
                      <td className="px-4 py-3">
                        {naira(p.commission_owed_ngn)}
                        {p.commission_paid_ngn > 0 && (
                          <span className="block text-muted-foreground">
                            {naira(p.commission_paid_ngn)} paid
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <select
                          value={p.status}
                          disabled={busyId === p.id}
                          onChange={(e) =>
                            setPartnerStatus(p, e.target.value as Partner["status"])
                          }
                          aria-label={`Status for ${p.code}`}
                          className={selectClass}
                        >
                          <option value="active">Active</option>
                          <option value="suspended">Suspended</option>
                          <option value="ended">Ended</option>
                        </select>
                      </td>
                      <td className="px-4 py-3">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => openEdit(p)}
                        >
                          {openPartnerId === p.id ? "Close" : "Edit"}
                        </Button>
                      </td>
                    </tr>
                    {openPartnerId === p.id && (
                      <tr className="border-b border-border bg-muted/40">
                        <td colSpan={7} className="px-4 py-4">
                          <div className="mb-4 max-w-sm">
                            <Label htmlFor="edit-code">Referral code</Label>
                            <Input
                              id="edit-code"
                              value={editForm.code ?? ""}
                              onChange={(e) =>
                                setEditForm((f) => ({
                                  ...f,
                                  code: e.target.value.toUpperCase().replace(/\s+/g, "-"),
                                }))
                              }
                              placeholder="e.g. NETSERVICES"
                              maxLength={32}
                              className="mt-1 font-mono font-semibold"
                            />
                            {(editForm.code ?? p.code).trim().toUpperCase() !== p.code && (
                              <p
                                role="alert"
                                className="mt-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-400"
                              >
                                Changing the code stops the old code and any referral
                                links using it (like ?ref={p.code}) from working.
                                Past orders keep the old code in their history.
                              </p>
                            )}
                          </div>
                          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                            {editField("Customer discount %", "discountPercent", "number")}
                            {editField("Commission per card (₦)", "commissionNgn", "number")}
                            {editField("Tier 2 commission (₦)", "commissionTier2Ngn", "number")}
                            {editField("Tier 2 after sales", "tier2Threshold", "number")}
                            {editField("Bank name", "bankName")}
                            {editField("Account name", "bankAccountName")}
                            {editField("Account number", "bankAccountNumber")}
                          </div>
                          <div className="mt-4">
                            <Label htmlFor="edit-adminNote">Internal note</Label>
                            <Textarea
                              id="edit-adminNote"
                              rows={2}
                              maxLength={1000}
                              value={editForm.adminNote ?? ""}
                              onChange={(e) =>
                                setEditForm((f) => ({ ...f, adminNote: e.target.value }))
                              }
                              className="mt-1"
                            />
                          </div>
                          <div className="mt-4 flex gap-3">
                            <Button
                              type="button"
                              size="sm"
                              disabled={busyId === p.id}
                              onClick={() => savePartner(p)}
                            >
                              Save partner
                            </Button>
                            <button
                              type="button"
                              onClick={() => setOpenPartnerId(null)}
                              className="text-sm text-muted-foreground hover:text-foreground"
                            >
                              Cancel
                            </button>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <OneTimeCodes />
    </AdminShell>
  );
}
