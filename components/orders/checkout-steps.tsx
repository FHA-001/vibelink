"use client";

import { motion, useReducedMotion } from "framer-motion";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

const STEPS = ["Design", "Delivery", "Payment", "Done"] as const;

/**
 * Checkout progress: Design -> Delivery -> Payment -> Done.
 * `current` is the 0-based step the customer is on; earlier steps are
 * shown complete. The connecting bar animates as steps complete.
 */
export function CheckoutSteps({ current }: { current: number }) {
  const reduce = useReducedMotion();
  const progress = Math.min(Math.max(current, 0), STEPS.length - 1) / (STEPS.length - 1);

  return (
    <ol aria-label="Checkout progress" className="relative flex items-start justify-between">
      <span
        aria-hidden="true"
        className="absolute left-5 right-5 top-5 h-0.5 -translate-y-1/2 rounded bg-border"
      />
      <motion.span
        aria-hidden="true"
        className="absolute left-5 top-5 h-0.5 origin-left -translate-y-1/2 rounded bg-primary"
        style={{ width: "calc(100% - 2.5rem)" }}
        initial={false}
        animate={{ scaleX: progress }}
        transition={reduce ? { duration: 0 } : { duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
      />
      {STEPS.map((label, i) => {
        const done = i < current;
        const active = i === current;
        return (
          <li key={label} className="relative z-10 flex w-16 flex-col items-center gap-1.5">
            <motion.span
              aria-current={active ? "step" : undefined}
              initial={false}
              animate={reduce ? {} : { scale: active ? 1.12 : 1 }}
              transition={{ type: "spring", stiffness: 320, damping: 20 }}
              className={cn(
                "flex size-10 items-center justify-center rounded-full border-2 text-sm font-semibold transition-colors duration-300",
                done
                  ? "border-primary bg-primary text-primary-foreground"
                  : active
                    ? "border-primary bg-card text-navy-ink"
                    : "border-border bg-card text-muted-foreground",
              )}
            >
              {done ? <Check className="size-4" aria-hidden="true" /> : i + 1}
            </motion.span>
            <span
              className={cn(
                "text-xs font-medium",
                active ? "text-navy-ink" : "text-muted-foreground",
              )}
            >
              {label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** Animated success tick shown when an order is placed. */
export function OrderSuccessMark() {
  const reduce = useReducedMotion();
  return (
    <motion.span
      aria-hidden="true"
      initial={reduce ? false : { scale: 0.4, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={
        reduce
          ? { duration: 0 }
          : { type: "spring", stiffness: 260, damping: 16, delay: 0.1 }
      }
      className="flex size-12 shrink-0 items-center justify-center rounded-full bg-primary/15"
    >
      <motion.span
        initial={reduce ? false : { scale: 0 }}
        animate={{ scale: 1 }}
        transition={reduce ? { duration: 0 } : { delay: 0.28, type: "spring", stiffness: 380, damping: 15 }}
        className="flex size-8 items-center justify-center rounded-full bg-primary text-primary-foreground"
      >
        <Check className="size-5" />
      </motion.span>
    </motion.span>
  );
}
