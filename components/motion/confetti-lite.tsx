"use client";

import { motion, useReducedMotion } from "framer-motion";

const COLOURS = ["#C9A227", "#2A9D8F", "#182D3A", "#E0BC45", "#5CCBAE"];

// Fixed spread (no Math.random) so server and client agree and the
// burst looks the same every time: angle, distance, size, spin, delay.
const PIECES = Array.from({ length: 26 }, (_, i) => {
  const angle = (i / 26) * Math.PI * 2 + (i % 5) * 0.14;
  const distance = 52 + ((i * 37) % 64);
  return {
    x: Math.cos(angle) * distance,
    y: Math.sin(angle) * distance - 26,
    size: 5 + ((i * 13) % 5),
    rotate: ((i * 67) % 360) - 180,
    delay: (i % 6) * 0.025,
    colour: COLOURS[i % COLOURS.length],
    round: i % 3 === 0,
  };
});

/**
 * One small brand-colour burst, centred on its (relative) parent.
 * Used once, when an order is placed. Renders nothing under
 * prefers-reduced-motion and never intercepts clicks.
 */
export function ConfettiLite() {
  const reduce = useReducedMotion();
  if (reduce) return null;
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute left-1/2 top-1/2 z-10"
    >
      {PIECES.map((p, i) => (
        <motion.span
          key={i}
          initial={{ x: 0, y: 0, opacity: 1, rotate: 0, scale: 1 }}
          animate={{
            x: p.x,
            y: [0, p.y, p.y + 46],
            opacity: [1, 1, 0],
            rotate: p.rotate,
            scale: [1, 1, 0.7],
          }}
          transition={{ duration: 1.05, delay: p.delay, ease: [0.16, 0.84, 0.44, 1] }}
          className="absolute block"
          style={{
            width: p.size,
            height: p.round ? p.size : p.size * 0.55,
            backgroundColor: p.colour,
            borderRadius: p.round ? "9999px" : "2px",
          }}
        />
      ))}
    </span>
  );
}
