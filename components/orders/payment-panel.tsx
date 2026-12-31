"use client";

import { useState } from "react";
import { ConfirmButton } from "@/components/motion/confirm-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "@/components/ui/use-toast";
import { createClient } from "@/lib/supabase";
import { formatNaira } from "@/lib/card-pricing";
import { PAYMENT_BANK_DETAILS } from "@/lib/partner-orders";

export async function authToken(): Promise<string | null> {
  const supabase = createClient();
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}

/** Bank-transfer instructions + receipt upload for one order. */
export function PaymentPanel({
  orderId,
  reference,
  totalNgn,
  onUploaded,
}: {
  orderId: string;
  reference: string;
  totalNgn: number;
  onUploaded?: () => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [justUploaded, setJustUploaded] = useState(false);

  async function upload() {
    if (!file) {
      toast({ title: "Choose your receipt file first" });
      return;
    }
    setBusy(true);
    try {
      const token = await authToken();
      if (!token) throw new Error("Please sign in again");
      const form = new FormData();
      form.append("receipt", file);
      const res = await fetch(`/api/orders/${orderId}/receipt`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: form,
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error ?? "Upload failed");
      toast({
        title: "Receipt uploaded",
        description: "We will confirm your payment against the bank credit.",
      });
      // Hold the success tick briefly before the parent moves on.
      setJustUploaded(true);
      await new Promise((resolve) => setTimeout(resolve, 750));
      setFile(null);
      setJustUploaded(false);
      onUploaded?.();
    } catch (err) {
      toast({
        title: "Could not upload receipt",
        description: err instanceof Error ? err.message : "Please try again",
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-2xl border border-border bg-card p-4 text-left">
      <h3 className="font-heading text-base font-semibold text-navy">
        Pay by bank transfer
      </h3>
      <dl className="mt-3 space-y-1 text-sm">
        <div className="flex justify-between gap-4">
          <dt className="text-muted-foreground">Bank</dt>
          <dd className="font-medium">{PAYMENT_BANK_DETAILS.bankName}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-muted-foreground">Account name</dt>
          <dd className="font-medium">{PAYMENT_BANK_DETAILS.accountName}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-muted-foreground">Account number</dt>
          <dd className="font-medium">{PAYMENT_BANK_DETAILS.accountNumber}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-muted-foreground">Amount</dt>
          <dd className="font-semibold">{formatNaira(totalNgn)}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-muted-foreground">Transfer narration</dt>
          <dd className="font-semibold">{reference}</dd>
        </div>
      </dl>
      <p className="mt-3 text-sm text-muted-foreground">
        Use your order reference as the transfer narration, then upload your
        receipt here. We confirm payment against the bank credit before
        printing starts.
      </p>
      <div className="mt-4 space-y-2">
        <Label htmlFor={`receipt-${orderId}`}>Payment receipt (image or PDF, max 5 MB)</Label>
        <Input
          id={`receipt-${orderId}`}
          type="file"
          accept="image/jpeg,image/png,image/webp,application/pdf"
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
        />
        <ConfirmButton
          state={justUploaded ? "success" : busy ? "pending" : "idle"}
          idleLabel="Upload receipt"
          pendingLabel="Uploading..."
          successLabel="Receipt uploaded"
          size="default"
          onClick={upload}
          disabled={!file}
        />
      </div>
    </div>
  );
}
