"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Send } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { playSuccess, playSwoosh } from "@/lib/sound";
import { SuccessTick, type ButtonState } from "./confirm-button";

const EASE = [0.22, 1, 0.36, 1] as const;

type SendButtonProps = {
  state?: ButtonState;
  idleLabel: ReactNode;
  pendingLabel?: ReactNode;
  successLabel?: ReactNode;
  type?: "button" | "submit";
  disabled?: boolean;
  onClick?: () => void;
  variant?: "default" | "navy" | "outline" | "secondary";
  size?: "default" | "lg" | "sm";
  className?: string;
  sound?: boolean;
};

/**
 * Submit button with a paper-plane morph: the plane lifts and flies out
 * while sending, then a tick draws in on the teal success fill. Hold the
 * "success" state briefly before swapping the screen. Reduced-motion safe.
 */
export function SendButton({
  state = "idle",
  idleLabel,
  pendingLabel = "Sending...",
  successLabel = "Sent",
  type = "submit",
  disabled = false,
  onClick,
  variant = "default",
  size = "default",
  className,
  sound = true,
}: SendButtonProps) {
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
        if (sound) playSwoosh();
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
          {state === "success" ? (
            <SuccessTick />
          ) : state === "pending" && !reduce ? (
            <motion.span
              aria-hidden="true"
              className="inline-flex"
              animate={{
                x: [0, 16, -16, 0],
                y: [0, -10, 6, 0],
                opacity: [1, 0, 0, 1],
                rotate: [0, 12, -8, 0],
              }}
              transition={{ duration: 1.15, repeat: Infinity, ease: "easeInOut" }}
            >
              <Send className="size-4" />
            </motion.span>
          ) : (
            <Send className="size-4" aria-hidden="true" />
          )}
          <span aria-live="polite">{label}</span>
        </motion.span>
      </AnimatePresence>
    </motion.button>
  );
}
