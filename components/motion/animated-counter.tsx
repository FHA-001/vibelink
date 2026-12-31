"use client";

import { useEffect, useRef, useState } from "react";
import { animate, useInView, useReducedMotion } from "framer-motion";

/**
 * Counts up to `value` when scrolled into view (admin KPI numbers).
 * Re-animates from the previous value when the figure refreshes.
 * `format` turns the running number into display text, e.g. naira.
 * Reduced motion shows the final value immediately.
 */
export function AnimatedCounter({
  value,
  format = (n) => Math.round(n).toLocaleString("en-NG"),
  duration = 0.9,
  className,
}: {
  value: number;
  format?: (n: number) => string;
  duration?: number;
  className?: string;
}) {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: "-40px" });
  const [display, setDisplay] = useState(0);
  const fromRef = useRef(0);

  useEffect(() => {
    if (!inView) return;
    if (reduce) {
      // Rendered value already jumps straight to the final figure.
      fromRef.current = value;
      return;
    }
    const controls = animate(fromRef.current, value, {
      duration,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (n) => setDisplay(n),
      onComplete: () => {
        fromRef.current = value;
      },
    });
    return () => controls.stop();
  }, [inView, value, duration, reduce]);

  return (
    <span ref={ref} className={className}>
      {format(reduce ? value : display)}
    </span>
  );
}
