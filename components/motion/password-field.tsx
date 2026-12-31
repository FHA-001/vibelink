"use client";

import { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Eye, EyeOff } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/**
 * Liquid-glass password input matching the verify-email OTP boxes:
 * translucent surface over soft brand glows, gold focus ring, and an eye
 * toggle that morphs (rotate + scale swap). Purely presentational -
 * value/onChange logic stays with the page.
 */
export function PasswordField({
  className,
  ...props
}: Omit<React.InputHTMLAttributes<HTMLInputElement>, "type">) {
  const [show, setShow] = useState(false);
  const reduce = useReducedMotion();

  return (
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
        className={cn(
          "relative border-white/60 bg-white/40 pr-12 shadow-[inset_0_1px_0_rgb(255_255_255/0.65),0_8px_20px_-12px_rgb(24_45_58/0.45)] backdrop-blur-xl focus-visible:border-[#C9A227]/70 focus-visible:ring-[#C9A227]/40 dark:border-white/20 dark:bg-white/10",
          className,
        )}
      />
      <motion.button
        type="button"
        onClick={() => setShow((v) => !v)}
        whileTap={reduce ? undefined : { scale: 0.85 }}
        className="absolute right-1.5 top-1/2 z-10 flex size-10 -translate-y-1/2 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:text-navy-ink"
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
  );
}
