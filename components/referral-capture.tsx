"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { BadgePercent } from "lucide-react";
import { captureReferralCode } from "@/lib/referral";

/**
 * Captures ?ref=CODE on landing pages (e.g. /cards), remembers it for
 * checkout, and confirms the saving to the visitor. Renders nothing when
 * there is no referral code.
 */
export function ReferralCapture() {
  const [code, setCode] = useState<string | null>(null);
  const reduce = useReducedMotion();

  useEffect(() => {
    const raf = requestAnimationFrame(() => setCode(captureReferralCode()));
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <AnimatePresence>
      {code && (
        <motion.p
          role="status"
          initial={reduce ? false : { opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
          className="mx-auto mb-8 flex w-fit max-w-full items-center gap-2 rounded-full border border-primary/40 bg-primary/10 px-4 py-2 text-sm font-medium text-navy-ink"
        >
          <BadgePercent className="size-4 shrink-0 text-gold" aria-hidden="true" />
          Code {code} saved - your discount applies at checkout.
        </motion.p>
      )}
    </AnimatePresence>
  );
}
