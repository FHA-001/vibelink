"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Loader2 } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { playPop, playSuccess } from "@/lib/sound";

export type ButtonState = "idle" | "pending" | "success";

const EASE = [0.22, 1, 0.36, 1] as const;

/** Animated tick that draws itself in. Shared by the motion buttons. */
export function SuccessTick({ className }: { className?: string }) {
  const reduce = useReducedMotion();
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={3}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={cn("size-5", className)}
    >
      <motion.path
        d="M4 12.5l5 5L20 6.5"
        initial={reduce ? false : { pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 0.35, ease: EASE }}
      />
    </svg>
  );
}

type ConfirmButtonProps = {
  state?: ButtonState;
  idleLabel: ReactNode;
  pendingLabel?: ReactNode;
  successLabel?: ReactNode;
  /** Icon shown in the idle state. */
  icon?: ReactNode;
  type?: "button" | "submit";
  disabled?: boolean;
  onClick?: () => void;
  variant?: "default" | "navy" | "outline" | "secondary";
  size?: "default" | "lg" | "sm";
  className?: string;
  /** Set false to silence this button. */
  sound?: boolean;
};

/**
 * Primary action button that morphs idle -> progress (spinner + sliding
 * progress bar) -> success (teal fill + drawn tick). The caller owns the
 * state; hold "success" briefly before navigating/replacing the screen so
 * the tick is seen. Respects prefers-reduced-motion.
 */
export function ConfirmButton({
  state = "idle",
  idleLabel,
  pendingLabel = "Working...",
  successLabel = "Done",
  icon,
  type = "button",
  disabled = false,
  onClick,
  variant = "default",
  size = "lg",
  className,
  sound = true,
}: ConfirmButtonProps) {
  const reduce = useReducedMotion();
  const prev = useRef(state);

  useEffect(() => {
    if (sound && prev.current !== "success" && state === "success") {
      playSuccess();
    }
    prev.current = state;
  }, [state, sound]);

  const label =
    state === "pending" ? pendingLabel : state === "success" ? successLabel : idleLabel;

  return (
    <motion.button
      type={type}
      disabled={disabled || state !== "idle"}
      aria-busy={state === "pending"}
      onClick={() => {
        if (sound) playPop();
        onClick?.();
      }}
      whileTap={reduce || disabled ? undefined : { scale: 0.98 }}
      style={
        state === "success"
          ? { backgroundColor: "#2A9D8F", color: "#FFFFFF" }
          : undefined
      }
      className={cn(
        buttonVariants({ variant, size }),
        "relative overflow-hidden transition-colors duration-300",
        className,
      )}
    >
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={state}
          initial={reduce ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reduce ? undefined : { opacity: 0, y: -8 }}
          transition={{ duration: 0.18, ease: EASE }}
          className="inline-flex items-center gap-2"
        >
          {state === "pending" ? (
            <Loader2 className="size-5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
          ) : state === "success" ? (
            <SuccessTick />
          ) : (
            icon
          )}
          <span aria-live="polite">{label}</span>
        </motion.span>
      </AnimatePresence>

      {state === "pending" &&
        (reduce ? (
          <span aria-hidden="true" className="absolute bottom-0 left-0 h-[3px] w-3/5 bg-navy/40" />
        ) : (
          <motion.span
            aria-hidden="true"
            className="absolute bottom-0 left-0 h-[3px] w-2/5 rounded-full bg-navy/45"
            animate={{ x: ["-110%", "260%"] }}
            transition={{ duration: 1.1, repeat: Infinity, ease: "easeInOut" }}
          />
        ))}
    </motion.button>
  );
}
