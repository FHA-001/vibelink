"use client";

import { useState, type ReactNode } from "react";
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
  variant?: "default" | "navy" | "outline" | "secondary";
  size?: "default" | "lg" | "sm";
  className?: string;
  sound?: boolean;
};

/**
 * Order/buy link with a cart-to-check morph: the cart nudges on hover and
 * swaps for a drawn tick the moment it is tapped, while navigation carries
 * on as normal (no artificial delay). Reduced-motion safe.
 */
export function OrderButton({
  href,
  label,
  clickedLabel,
  variant = "outline",
  size = "lg",
  className,
  sound = true,
}: OrderButtonProps) {
  const reduce = useReducedMotion();
  const [clicked, setClicked] = useState(false);

  return (
    <Link
      href={href}
      onClick={() => {
        if (sound) playPop();
        setClicked(true);
      }}
      className={cn(
        buttonVariants({ variant, size }),
        "group/order relative overflow-hidden transition-colors duration-300",
        clicked && "border-transparent text-white",
        className,
      )}
      style={clicked ? { backgroundColor: "#2A9D8F" } : undefined}
    >
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={clicked ? "clicked" : "idle"}
          initial={reduce ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reduce ? undefined : { opacity: 0, y: -8 }}
          transition={{ duration: 0.16, ease: EASE }}
          className="inline-flex items-center gap-2"
        >
          {clicked ? (
            <SuccessTick className="size-5" />
          ) : (
            <ShoppingCart
              aria-hidden="true"
              className="size-5 transition-transform duration-300 group-hover/order:-rotate-6 group-hover/order:translate-x-0.5 motion-reduce:transition-none"
            />
          )}
          <span>{clicked ? (clickedLabel ?? label) : label}</span>
        </motion.span>
      </AnimatePresence>
    </Link>
  );
}
