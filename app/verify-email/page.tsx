"use client";

import { useState, useEffect, useRef, Suspense } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { ConfirmButton } from "@/components/motion/confirm-button";
import { Loader2, MailCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Logo } from "@/components/logo";
import { verifySignupCode, resendSignupEmail, getUserProfile } from "@/lib/auth";
import { getSafeRedirectWithFallback } from "@/lib/redirect";
import { Turnstile, TURNSTILE_SITE_KEY } from "@/components/turnstile";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";

const OTP_LENGTH = 6;
const RESEND_SECONDS = 60;

function VerifyEmailContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const email = searchParams.get("email") || "";
  const safeRedirect = getSafeRedirectWithFallback(searchParams.get("redirect"), "/my-card");
  const fromSignin = searchParams.get("from") === "signin";

  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [isVerifying, setIsVerifying] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [cooldown, setCooldown] = useState(fromSignin ? 0 : RESEND_SECONDS);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaReset, setCaptchaReset] = useState(0);
  const reduceMotion = useReducedMotion();
  const digitRefs = useRef<Array<HTMLInputElement | null>>([]);

  const setDigit = (index: number, raw: string) => {
    const digits = raw.replace(/\D/g, "");
    if (!digits) {
      setCode((prev) => prev.slice(0, index) + prev.slice(index + 1));
      return;
    }
    // Typing or pasting fills forward from this box.
    const next = (code.slice(0, index) + digits).slice(0, OTP_LENGTH);
    setCode(next);
    digitRefs.current[Math.min(index + digits.length, OTP_LENGTH - 1)]?.focus();
  };

  const handleDigitKey = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !code[index] && index > 0) {
      e.preventDefault();
      setCode((prev) => prev.slice(0, index - 1) + prev.slice(index));
      digitRefs.current[index - 1]?.focus();
    }
    if (e.key === "ArrowLeft" && index > 0) digitRefs.current[index - 1]?.focus();
    if (e.key === "ArrowRight" && index < OTP_LENGTH - 1) {
      digitRefs.current[index + 1]?.focus();
    }
  };

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setInfo("");

    if (code.length !== OTP_LENGTH) {
      setError(`Enter the ${OTP_LENGTH}-digit code from your email`);
      return;
    }

    setIsVerifying(true);
    try {
      const result = await verifySignupCode(email, code);
      if (result.success && result.user) {
        const profile = await getUserProfile(result.user.id);
        if (profile) {
          router.push(safeRedirect);
        } else {
          router.push(`/complete-profile?redirect=${encodeURIComponent(safeRedirect)}`);
        }
        return;
      }
      setError("That code is wrong or has expired. Check the code or send a new one.");
    } catch {
      setError("An unexpected error occurred");
    } finally {
      setIsVerifying(false);
    }
  };

  const handleResend = async () => {
    setError("");
    setInfo("");

    if (TURNSTILE_SITE_KEY && !captchaToken) {
      setError("Please complete the security check");
      return;
    }

    setIsResending(true);
    try {
      const result = await resendSignupEmail(email, safeRedirect, captchaToken ?? undefined);
      if (result.success) {
        setInfo("A new code is on its way. Check your spam folder too.");
        setCooldown(RESEND_SECONDS);
      } else {
        setError(result.error || "Could not send a new code. Try again soon.");
      }
    } finally {
      setIsResending(false);
      setCaptchaReset((n) => n + 1);
    }
  };

  return (
    <div className="page-canvas min-h-screen flex flex-col">
      <nav aria-label="Site" className="mx-auto flex w-full max-w-7xl items-center justify-between px-4 py-5 sm:px-8">
        <Link href="/">
          <Logo />
        </Link>
      </nav>

      <main id="main-content" className="flex-1 flex items-center justify-center px-4 sm:px-6 py-8">
        <div className="w-full max-w-md">
          <Card>
            <CardHeader className="text-center">
              <div className="mx-auto mb-2 flex size-12 items-center justify-center rounded-full bg-primary/10">
                <MailCheck className="size-6 text-gold" />
              </div>
              <CardTitle className="text-2xl sm:text-3xl">Check your email</CardTitle>
              <CardDescription className="text-base">
                {email
                  ? <>We sent a {OTP_LENGTH}-digit code to <strong>{email}</strong>. It can take a minute. Check spam if you do not see it.</>
                  : "Enter your email on the sign up page to get a code."}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {!email ? (
                <Button className="w-full" render={<Link href="/signup" />}>
                  Go to sign up
                </Button>
              ) : (
                <form onSubmit={handleVerify} className="space-y-5">
                  {error && (
                    <Alert variant="destructive">
                      <AlertDescription>{error}</AlertDescription>
                    </Alert>
                  )}
                  {info && (
                    <Alert className="border-green-500/40 bg-green-500/10 text-green-700 dark:text-green-400">
                      <AlertDescription>{info}</AlertDescription>
                    </Alert>
                  )}

                  <div className="space-y-2">
                    <Label id="code-label">Confirmation code</Label>
                    {/* Liquid glass digits over soft brand-colour glows, so the
                        backdrop blur has something to refract. */}
                    <div className="relative rounded-3xl px-2 py-4">
                      <div aria-hidden="true" className="absolute inset-0 overflow-hidden rounded-3xl">
                        <div className="absolute -left-6 -top-10 size-32 rounded-full bg-[#2A9D8F]/35 blur-2xl" />
                        <div className="absolute -bottom-12 left-1/3 size-32 rounded-full bg-[#C9A227]/35 blur-2xl" />
                        <div className="absolute -right-6 -top-8 size-28 rounded-full bg-[#182D3A]/25 blur-2xl dark:bg-[#2A9D8F]/25" />
                      </div>
                      <div
                        role="group"
                        aria-labelledby="code-label"
                        className="relative flex justify-center gap-2 sm:gap-2.5"
                      >
                        {Array.from({ length: OTP_LENGTH }, (_, i) => (
                          <motion.input
                            key={i}
                            ref={(el) => {
                              digitRefs.current[i] = el;
                            }}
                            aria-label={`Digit ${i + 1} of ${OTP_LENGTH}`}
                            inputMode="numeric"
                            autoComplete={i === 0 ? "one-time-code" : "off"}
                            maxLength={1}
                            placeholder="0"
                            value={code[i] ?? ""}
                            onChange={(e) => setDigit(i, e.target.value)}
                            onKeyDown={(e) => handleDigitKey(i, e)}
                            onPaste={(e) => {
                              e.preventDefault();
                              setDigit(0, e.clipboardData.getData("text"));
                            }}
                            onFocus={(e) => e.target.select()}
                            disabled={isVerifying}
                            initial={reduceMotion ? false : { opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: reduceMotion ? 0 : i * 0.06, duration: 0.35 }}
                            className={`h-14 w-11 rounded-2xl border text-center text-2xl font-semibold text-navy shadow-[inset_0_1px_0_rgb(255_255_255/0.65),0_8px_20px_-10px_rgb(24_45_58/0.45)] backdrop-blur-xl transition-colors placeholder:text-navy/25 focus:outline-none focus:ring-2 focus:ring-[#C9A227]/70 disabled:opacity-60 sm:w-12 dark:text-ivory dark:placeholder:text-ivory/25 ${
                              code[i]
                                ? "border-[#2A9D8F]/50 bg-[#2A9D8F]/15 dark:bg-[#2A9D8F]/20"
                                : "border-white/60 bg-white/40 dark:border-white/20 dark:bg-white/10"
                            }`}
                          />
                        ))}
                      </div>
                    </div>
                  </div>

                  <ConfirmButton
                    type="submit"
                    state={isVerifying ? "pending" : "idle"}
                    idleLabel="Confirm email"
                    pendingLabel="Confirming..."
                    className="w-full"
                  />

                  <p className="text-center text-sm text-muted-foreground">
                    You can also tap the link in the email instead.
                  </p>

                  <Turnstile onToken={setCaptchaToken} resetSignal={captchaReset} />

                  <Button
                    type="button"
                    variant="outline"
                    className="w-full"
                    onClick={handleResend}
                    disabled={cooldown > 0 || isResending}
                  >
                    {isResending
                      ? "Sending..."
                      : cooldown > 0
                        ? `Send a new code in ${cooldown}s`
                        : "Send a new code"}
                  </Button>

                  <p className="text-center text-sm text-muted-foreground">
                    Wrong email?{" "}
                    <Link href="/signup" className="text-gold hover:underline font-medium">
                      Start again
                    </Link>
                  </p>
                </form>
              )}
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-background flex items-center justify-center"><Loader2 className="w-8 h-8 animate-spin text-gold" /></div>}>
      <VerifyEmailContent />
    </Suspense>
  );
}