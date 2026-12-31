"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ShoppingCart } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { playPop } from "@/lib/sound";
import { SuccessTick } from "./confirm-button";

const EASE = [0.22, 1, 0.36, 1] as const;

type OrderButtonProps = {
  href: string;
  label: ReactNode;
  /** Label after the tap, while the next page loads. Defaults to label. */
  clickedLabel?: ReactNode;
  /** Optional price shown after a divider, e.g. "₦9,500". Slides away on tap. */
  price?: ReactNode;
  variant?: "default" | "navy" | "outline" | "secondary";
  size?: "default" | "lg" | "sm";
  className?: string;
  sound?: boolean;
};

type Phase = "idle" | "rolling" | "done";

/**
 * Buy-now style pill button: cart nudges/rolls on hover; on tap a teal
 * fill sweeps across, the cart rolls through, the price/label slide, and
 * a tick draws itself in - while navigation carries on as normal (no
 * artificial delay). Reduced-motion: plain colour + tick swap.
 */
export function OrderButton({
  href,
  label,
  clickedLabel,
  price,
  variant = "outline",
  size = "lg",
  className,
  sound = true,
}: OrderButtonProps) {
  const reduce = useReducedMotion();
  const [phase, setPhase] = useState<Phase>("idle");
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const clicked = phase !== "idle";

  return (
    <Link
      href={href}
      onClick={() => {
        if (sound) playPop();
        if (reduce) {
          setPhase("done");
          return;
        }
        setPhase("rolling");
        timer.current = window.setTimeout(() => setPhase("done"), 420);
      }}
      className={cn(
        buttonVariants({ variant, size }),
        "group/order relative overflow-hidden rounded-full transition-colors duration-300",
        clicked && "border-transparent text-white",
        className,
      )}
    >
      {/* Teal fill sweep on tap */}
      <motion.span
        aria-hidden="true"
        className="absolute inset-0 origin-left bg-[#2A9D8F]"
        initial={false}
        animate={{ scaleX: clicked ? 1 : 0 }}
        transition={{ duration: reduce ? 0 : 0.38, ease: EASE }}
      />
      <span className="relative inline-flex items-center gap-2">
        <span className="relative flex size-5 items-center justify-center">
          <AnimatePresence mode="wait" initial={false}>
            {phase === "done" ? (
              <motion.span
                key="tick"
                initial={reduce ? false : { opacity: 0, scale: 0.5 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ type: "spring", stiffness: 500, damping: 22 }}
                className="inline-flex"
              >
                <SuccessTick className="size-5" />
              </motion.span>
            ) : (
              <motion.span
                key="cart"
                initial={false}
                animate={
                  reduce
                    ? undefined
                    : phase === "rolling"
                      ? { x: [0, 26, 10], rotate: [0, 10, 0], opacity: [1, 1, 0] }
                      : { x: 0, rotate: 0, opacity: 1 }
                }
                transition={{ duration: 0.42, ease: EASE }}
                className="inline-flex"
              >
                <ShoppingCart
                  aria-hidden="true"
                  className="size-5 transition-transform duration-300 group-hover/order:-rotate-6 group-hover/order:translate-x-1 motion-reduce:transition-none"
                />
              </motion.span>
            )}
          </AnimatePresence>
        </span>
        <span className="relative overflow-hidden">
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={clicked ? "clicked" : "idle"}
              initial={reduce ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduce ? undefined : { opacity: 0, y: -10 }}
              transition={{ duration: 0.18, ease: EASE, delay: phase === "rolling" ? 0.12 : 0 }}
              className="inline-flex items-center gap-2"
            >
              <span>{clicked ? (clickedLabel ?? label) : label}</span>
              {!clicked && price != null && (
                <>
                  <span aria-hidden="true" className="h-4 w-px bg-current opacity-30" />
                  <span>{price}</span>
                </>
              )}
            </motion.span>
          </AnimatePresence>
        </span>
      </span>
    </Link>
  );
}
