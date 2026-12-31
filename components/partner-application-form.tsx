"use client";

import { useState } from "react";
import { Check } from "lucide-react";
import { SendButton } from "@/components/motion/send-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Turnstile, TURNSTILE_SITE_KEY } from "@/components/turnstile";

const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export function PartnerApplicationForm() {
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [justSent, setJustSent] = useState(false);
  const [error, setError] = useState("");
  const [token, setToken] = useState<string | null>(null);
  const [resetSignal, setResetSignal] = useState(0);
  const [trap, setTrap] = useState("");
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [fields, setFields] = useState({
    fullName: "",
    businessName: "",
    email: "",
    phone: "",
    promotionMethod: "",
    socialLinks: "",
  });

  const set = (key: keyof typeof fields) => (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
  ) => setFields((f) => ({ ...f, [key]: e.target.value }));

  if (sent) {
    return (
      <div className="rounded-3xl border border-border bg-card p-8 text-center">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-primary/10">
          <Check className="h-7 w-7 text-gold" aria-hidden="true" />
        </div>
        <h3 className="mb-2 text-2xl font-semibold text-foreground">
          Application received
        </h3>
        <p className="text-muted-foreground">
          Thank you for applying. Every application is reviewed by a person,
          and we will email you once a decision is made. If approved, we
          will ask for your bank details then - never before.
        </p>
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!fields.fullName.trim()) return setError("Please enter your full name.");
    if (!EMAIL_PATTERN.test(fields.email.trim())) {
      return setError("Please enter a valid email address.");
    }
    if (fields.phone.trim().length < 5) {
      return setError("Please enter a valid phone number.");
    }
    if (!fields.promotionMethod.trim()) {
      return setError("Tell us how you plan to promote VibeLink.");
    }
    if (!acceptedTerms) {
      return setError("Please accept the partner terms to apply.");
    }
    if (TURNSTILE_SITE_KEY && !token) {
      return setError("Please complete the security check.");
    }

    setBusy(true);
    try {
      const res = await fetch("/api/partner-applications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...fields,
          acceptedTerms,
          token: token ?? "",
          company: trap,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Unable to send your application. Please try again.");
        setResetSignal((n) => n + 1);
        return;
      }
      // Let the paper-plane morph land before the confirmation replaces the form.
      setJustSent(true);
      await new Promise((resolve) => setTimeout(resolve, 700));
      setSent(true);
    } catch {
      setError("Unable to send your application. Please try again.");
      setResetSignal((n) => n + 1);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-3xl border border-border bg-card p-6 text-left sm:p-8"
      noValidate
    >
      <div className="grid gap-5 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="partner-name">Full name</Label>
          <Input
            id="partner-name"
            value={fields.fullName}
            onChange={set("fullName")}
            maxLength={120}
            autoComplete="name"
            required
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="partner-business">Business name (optional)</Label>
          <Input
            id="partner-business"
            value={fields.businessName}
            onChange={set("businessName")}
            maxLength={160}
            autoComplete="organization"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="partner-email">Email</Label>
          <Input
            id="partner-email"
            type="email"
            value={fields.email}
            onChange={set("email")}
            maxLength={254}
            autoComplete="email"
            required
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="partner-phone">Phone / WhatsApp</Label>
          <Input
            id="partner-phone"
            type="tel"
            value={fields.phone}
            onChange={set("phone")}
            maxLength={32}
            autoComplete="tel"
            required
          />
        </div>
      </div>

      <div className="mt-5 space-y-2">
        <Label htmlFor="partner-promotion">How will you promote VibeLink?</Label>
        <Textarea
          id="partner-promotion"
          value={fields.promotionMethod}
          onChange={set("promotionMethod")}
          maxLength={2000}
          rows={4}
          placeholder="For example: events I attend, my business customers, social media, organisations I belong to..."
          required
        />
      </div>

      <div className="mt-5 space-y-2">
        <Label htmlFor="partner-socials">Social links (optional)</Label>
        <Input
          id="partner-socials"
          value={fields.socialLinks}
          onChange={set("socialLinks")}
          maxLength={1000}
          placeholder="Instagram, TikTok, X or website links"
        />
      </div>

      {/* Hidden trap field: real people never see or fill this in. */}
      <div className="hidden" aria-hidden="true">
        <label>
          Company
          <input
            type="text"
            value={trap}
            onChange={(e) => setTrap(e.target.value)}
            tabIndex={-1}
            autoComplete="off"
          />
        </label>
      </div>

      <label className="mt-6 flex cursor-pointer items-start gap-3 text-sm text-muted-foreground">
        <input
          type="checkbox"
          checked={acceptedTerms}
          onChange={(e) => setAcceptedTerms(e.target.checked)}
          className="mt-0.5 h-4 w-4 shrink-0"
          required
        />
        <span>
          I accept the standard VibeLink partner terms: 10% customer
          discount with my code, commission per eligible card sale as
          described above, paid after delivery, and approval required
          before any code is issued.
        </span>
      </label>

      <div className="mt-6">
        <Turnstile onToken={setToken} resetSignal={resetSignal} />
      </div>

      {error && (
        <p role="alert" className="mt-4 text-sm text-destructive">
          {error}
        </p>
      )}

      <SendButton
        state={justSent ? "success" : busy ? "pending" : "idle"}
        idleLabel="Apply to become a partner"
        pendingLabel="Sending application..."
        successLabel="Application sent"
        size="lg"
        className="mt-6 w-full"
      />
    </form>
  );
}
