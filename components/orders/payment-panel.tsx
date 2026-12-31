"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { Check, Copy, CreditCard, Landmark, ShieldCheck } from "lucide-react";
import { ConfirmButton } from "@/components/motion/confirm-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "@/components/ui/use-toast";
import { createClient } from "@/lib/supabase";
import { formatNaira } from "@/lib/card-pricing";
import { PAYMENT_BANK_DETAILS } from "@/lib/partner-orders";
import { UBA_LOGO_DATA_URI } from "@/components/orders/uba-logo";

export async function authToken(): Promise<string | null> {
  const supabase = createClient();
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}

function CopyButton({
  value,
  label,
  dark = false,
}: {
  value: string;
  label: string;
  dark?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      const area = document.createElement("textarea");
      area.value = value;
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      document.execCommand("copy");
      area.remove();
    }
    setCopied(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 2000);
  }

  return (
    <button
      type="button"
      onClick={copy}
      aria-label={`Copy ${label}`}
      className={`flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition-all active:scale-95 ${
        copied
          ? "bg-[#1d6f66] text-white"
          : dark
            ? "bg-white/15 text-white ring-1 ring-white/25 backdrop-blur hover:bg-white/25"
            : "bg-navy/[0.07] text-navy ring-1 ring-navy/20 hover:bg-navy/[0.12]"
      }`}
    >
      {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
      {copied ? "Copied" : "Copy"}
    </button>
  );
}

/** Premium bank-transfer card + receipt upload for one order. */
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
  const [paystackBusy, setPaystackBusy] = useState(false);
  const paystackEnabled = Boolean(
    process.env.NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY?.trim(),
  );

  async function payWithPaystack() {
    setPaystackBusy(true);
    try {
      const token = await authToken();
      if (!token) throw new Error("Please sign in again");
      const res = await fetch(`/api/orders/${orderId}/paystack`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = (await res.json().catch(() => ({}))) as {
        authorizationUrl?: string;
        error?: string;
      };
      if (!res.ok || !json.authorizationUrl) {
        throw new Error(json.error ?? "Could not start Paystack payment");
      }
      // Hand off to Paystack's secure page; we verify on return.
      window.location.href = json.authorizationUrl;
    } catch (err) {
      toast({
        title: "Paystack unavailable",
        description:
          err instanceof Error ? err.message : "Please use bank transfer below",
      });
      setPaystackBusy(false);
    }
  }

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
    <div className="space-y-4 text-left">
      {paystackEnabled && (
        <section
          aria-label="Pay with Paystack"
          className="rounded-[1.75rem] border border-border bg-card p-5 shadow-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <h3 className="flex items-center gap-2 font-heading text-base font-semibold text-navy-ink">
                <CreditCard className="size-5 text-[#1d6f66]" /> Pay online
              </h3>
              <p className="mt-1 text-sm text-muted-foreground">
                Card, transfer or USSD via Paystack - confirmed instantly,
                no receipt upload needed.
              </p>
            </div>
            <button
              type="button"
              onClick={payWithPaystack}
              disabled={paystackBusy}
              className="min-h-11 shrink-0 rounded-full bg-[#1d6f66] px-5 text-sm font-semibold text-white shadow-lg transition-all hover:bg-[#175c54] active:scale-95 disabled:opacity-60"
            >
              {paystackBusy
                ? "Opening Paystack..."
                : `Pay ${formatNaira(totalNgn)} with Paystack`}
            </button>
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            Or pay by bank transfer below and upload your receipt.
          </p>
        </section>
      )}

      {/* Executive bank card */}
      <section
        aria-label="Bank transfer details"
        className="relative overflow-hidden rounded-[1.75rem] bg-gradient-to-br from-navy via-[#17394a] to-[#1d6f66] p-5 text-white shadow-2xl shadow-navy/30 ring-1 ring-white/20 sm:p-6"
      >
        <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-20 size-56 rounded-full bg-gold/25 blur-3xl" />
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-24 -left-10 size-56 rounded-full bg-[#2a9d8f]/40 blur-3xl" />
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-gold/80 to-transparent" />

        <div className="relative">
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-white p-1.5 shadow-lg ring-1 ring-black/5">
                <Image
                  src={UBA_LOGO_DATA_URI}
                  alt="UBA - United Bank for Africa"
                  width={148}
                  height={148}
                  className="h-full w-full object-contain"
                />
              </span>
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#E9CF72]">
                  <Landmark className="size-3.5" /> Bank transfer
                </p>
                <h3 className="mt-0.5 truncate font-heading text-lg font-semibold leading-tight text-white">
                  {PAYMENT_BANK_DETAILS.bankName}
                </h3>
                <p className="truncate text-xs text-white/80">United Bank for Africa</p>
              </div>
            </div>
            <span className="hidden shrink-0 items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-medium text-white/85 ring-1 ring-white/20 backdrop-blur min-[400px]:flex">
              <ShieldCheck className="size-3.5 text-[#E9CF72]" /> Secure
            </span>
          </div>

          <div className="mt-6 rounded-2xl bg-white/[0.08] p-4 ring-1 ring-white/15 backdrop-blur-md">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/85">
              Account number
            </p>
            <div className="mt-1.5 flex items-center justify-between gap-2">
              <p className="min-w-0 break-all font-mono text-[1.65rem] font-bold leading-none tracking-[0.08em] sm:text-3xl">
                {PAYMENT_BANK_DETAILS.accountNumber}
              </p>
              <CopyButton dark value={PAYMENT_BANK_DETAILS.accountNumber} label="account number" />
            </div>
            <p className="mt-3 border-t border-white/10 pt-3 text-sm">
              <span className="text-white/80">Account name&nbsp;&nbsp;</span>
              <span className="font-semibold tracking-wide">{PAYMENT_BANK_DETAILS.accountName}</span>
            </p>
          </div>

          <div className="mt-3 grid gap-3 min-[480px]:grid-cols-2">
            <div className="rounded-2xl bg-white p-4 text-navy shadow-lg">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#566673]">
                Amount to pay
              </p>
              <div className="mt-1 flex items-center justify-between gap-2">
                <p className="min-w-0 truncate font-heading text-2xl font-bold leading-none text-navy">
                  {formatNaira(totalNgn)}
                </p>
                <CopyButton value={String(totalNgn)} label="amount" />
              </div>
            </div>
            <div className="rounded-2xl bg-white/[0.08] p-4 ring-1 ring-white/15 backdrop-blur-md">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/85">
                Transfer narration
              </p>
              <div className="mt-1 flex items-center justify-between gap-2">
                <p className="min-w-0 truncate font-mono text-xl font-bold leading-none tracking-wide text-[#E9CF72]">
                  {reference}
                </p>
                <CopyButton dark value={reference} label="order reference" />
              </div>
            </div>
          </div>

          <p className="mt-4 text-[13px] leading-relaxed text-white/85">
            Transfer the exact amount and use{" "}
            <span className="font-semibold text-white">{reference}</span> as the
            narration so we can match your payment quickly. Then upload your
            receipt below - we confirm against the bank credit before printing.
          </p>
        </div>
      </section>

      {/* Receipt upload */}
      <section className="rounded-[1.75rem] border border-border bg-card p-5 shadow-sm">
        <div className="space-y-3">
          <Label htmlFor={`receipt-${orderId}`} className="text-sm font-semibold text-navy-ink">
            Payment receipt
            <span className="block text-xs font-normal text-muted-foreground">
              Image or PDF, max 5 MB
            </span>
          </Label>
          <Input
            id={`receipt-${orderId}`}
            type="file"
            accept="image/jpeg,image/png,image/webp,application/pdf"
            className="min-h-11 w-full max-w-full"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
          <ConfirmButton
            state={justUploaded ? "success" : busy ? "pending" : "idle"}
            idleLabel="Upload receipt"
            pendingLabel="Uploading..."
            successLabel="Receipt uploaded"
            size="default"
            className="min-h-11 w-full sm:w-auto"
            onClick={upload}
            disabled={!file}
          />
        </div>
      </section>
    </div>
  );
}
