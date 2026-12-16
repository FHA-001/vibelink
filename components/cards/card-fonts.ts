import { Barlow_Condensed, Nunito, Playfair_Display, Plus_Jakarta_Sans } from "next/font/google";
import type { CardFontKey } from "@/lib/card-design";

// Four fonts, all free to use in print. The same fonts draw the preview and the print file.
const modern = Plus_Jakarta_Sans({ subsets: ["latin"], weight: ["500", "700"], display: "swap" });
const classic = Playfair_Display({ subsets: ["latin"], weight: ["500", "700"], display: "swap" });
const friendly = Nunito({ subsets: ["latin"], weight: ["600", "800"], display: "swap" });
const compact = Barlow_Condensed({ subsets: ["latin"], weight: ["500", "600"], display: "swap" });

export type CardFont = {
  label: string;
  family: string;
  nameWeight: number;
  bodyWeight: number;
  className: string;
};

export const CARD_FONTS: Record<CardFontKey, CardFont> = {
  modern: {
    label: "Modern",
    family: modern.style.fontFamily,
    nameWeight: 700,
    bodyWeight: 500,
    className: modern.className,
  },
  classic: {
    label: "Classic",
    family: classic.style.fontFamily,
    nameWeight: 700,
    bodyWeight: 500,
    className: classic.className,
  },
  friendly: {
    label: "Friendly",
    family: friendly.style.fontFamily,
    nameWeight: 800,
    bodyWeight: 600,
    className: friendly.className,
  },
  compact: {
    label: "Compact",
    family: compact.style.fontFamily,
    nameWeight: 600,
    bodyWeight: 500,
    className: compact.className,
  },
};

// Waits until a font is ready, so the canvas never draws with a fallback font
export async function ensureCardFont(font: CardFont): Promise<void> {
  if (typeof document === "undefined" || !document.fonts) return;
  try {
    await Promise.all([
      document.fonts.load(`${font.nameWeight} 40px ${font.family}`),
      document.fonts.load(`${font.bodyWeight} 30px ${font.family}`),
    ]);
    await document.fonts.ready;
  } catch {
    // If loading fails, the browser falls back to a standard font
  }
}