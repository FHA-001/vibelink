"use client";

import { useId, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Eye, EyeOff } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/**
 * Liquid-glass password input matching the verify-email OTP boxes:
 * translucent surface over soft brand glows, gold focus ring, an eye
 * toggle that morphs (rotate + scale swap), and an optional playful
 * strength meter whose segments spring up and change colour as you type.
 * Purely presentational - value/onChange logic stays with the page.
 */

const SEGMENTS = 5;

function strengthScore(password: string): number {
  if (!password) return 0;
  let score = 0;
  if (password.length >= 6) score += 1;
  if (password.length >= 10) score += 1;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score += 1;
  if (/\d/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password)) score += 1;
  // A short password can never look strong, however varied it is.
  if (password.length < 6) score = Math.min(score, 1);
  return score;
}

const STRENGTH = [
  { label: "", className: "bg-muted" },
  { label: "Weak", className: "bg-red-400" },
  { label: "Okay", className: "bg-amber-400" },
  { label: "Good", className: "bg-[#C9A227]" },
  { label: "Strong", className: "bg-[#2A9D8F]" },
  { label: "Excellent", className: "bg-[#1E7A63]" },
] as const;

export function PasswordField({
  showStrength = false,
  className,
  ...props
}: Omit<React.InputHTMLAttributes<HTMLInputElement>, "type"> & {
  showStrength?: boolean;
}) {
  const [show, setShow] = useState(false);
  const reduce = useReducedMotion();
  const meterId = useId();
  const value = typeof props.value === "string" ? props.value : "";
  const score = strengthScore(value);
  const strength = STRENGTH[score];

  return (
    <div>
      <div className="relative">
        {/* Brand glows behind the glass, same recipe as the OTP boxes. */}
        <div aria-hidden="true" className="absolute inset-0 overflow-hidden rounded-xl">
          <div className="absolute -left-4 -top-8 size-24 rounded-full bg-[#2A9D8F]/30 blur-2xl" />
          <div className="absolute -bottom-10 left-1/3 size-24 rounded-full bg-[#C9A227]/30 blur-2xl" />
          <div className="absolute -right-4 -top-6 size-20 rounded-full bg-[#182D3A]/20 blur-2xl dark:bg-[#2A9D8F]/25" />
        </div>
        <Input
          {...props}
          type={show ? "text" : "password"}
          aria-describedby={
            [props["aria-describedby"], showStrength && value ? meterId : undefined]
              .filter(Boolean)
              .join(" ") || undefined
          }
          className={cn(
            "relative border-white/60 bg-white/40 pr-12 shadow-[inset_0_1px_0_rgb(255_255_255/0.65),0_8px_20px_-12px_rgb(24_45_58/0.45)] backdrop-blur-xl focus-visible:border-[#C9A227]/70 focus-visible:ring-[#C9A227]/40 dark:border-white/20 dark:bg-white/10",
            className,
          )}
        />
        <motion.button
          type="button"
          onClick={() => setShow((v) => !v)}
          whileTap={reduce ? undefined : { scale: 0.85 }}
          className="absolute right-1.5 top-1/2 z-10 flex size-10 -translate-y-1/2 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:text-navy"
          aria-label={show ? "Hide password" : "Show password"}
          aria-pressed={show}
        >
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={show ? "off" : "on"}
              initial={reduce ? false : { opacity: 0, rotate: -50, scale: 0.6 }}
              animate={{ opacity: 1, rotate: 0, scale: 1 }}
              exit={reduce ? undefined : { opacity: 0, rotate: 50, scale: 0.6 }}
              transition={{ duration: 0.18, ease: "easeOut" }}
              className="flex"
            >
              {show ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
            </motion.span>
          </AnimatePresence>
        </motion.button>
      </div>

      {showStrength && (
        <div
          className={cn(
            "grid transition-[grid-template-rows,opacity] duration-300 motion-reduce:transition-none",
            value ? "mt-2 grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0",
          )}
        >
          <div className="overflow-hidden">
            <div className="flex items-center gap-2">
              <div
                role="meter"
                aria-valuemin={0}
                aria-valuemax={SEGMENTS}
                aria-valuenow={score}
                aria-label="Password strength"
                className="flex flex-1 items-end gap-1"
              >
                {Array.from({ length: SEGMENTS }, (_, i) => (
                  <motion.span
                    key={i}
                    aria-hidden="true"
                    initial={false}
                    animate={
                      reduce
                        ? { opacity: 1 }
                        : {
                            scaleY: i < score ? 1 : 0.45,
                            y: i < score ? [0, -3, 0] : 0,
                          }
                    }
                    transition={{
                      type: "spring",
                      stiffness: 500,
                      damping: 22,
                      delay: reduce ? 0 : i * 0.04,
                    }}
                    className={cn(
                      "h-2 flex-1 origin-bottom rounded-full transition-colors duration-300",
                      i < score ? strength.className : "bg-muted",
                    )}
                  />
                ))}
              </div>
              <span
                id={meterId}
                aria-live="polite"
                className="min-w-16 text-right text-xs font-medium text-muted-foreground"
              >
                {strength.label}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
