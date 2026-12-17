import {
  Barlow_Condensed,
  Cormorant_Garamond,
  Lora,
  Montserrat,
  Nunito,
  Playfair_Display,
  Plus_Jakarta_Sans,
  Poppins,
  Roboto_Slab,
  Space_Grotesk,
} from "next/font/google";
import type { CardFontKey } from "@/lib/card-design";

// All free to use in print. The same fonts draw the preview and the print file.
// Essential fonts load with the page. The extra Premium fonts load only when chosen.
const modern = Plus_Jakarta_Sans({ subsets: ["latin"], weight: ["500", "700"], display: "swap" });
const classic = Playfair_Display({ subsets: ["latin"], weight: ["500", "700"], display: "swap" });
const friendly = Nunito({ subsets: ["latin"], weight: ["600", "800"], display: "swap" });
const compact = Barlow_Condensed({ subsets: ["latin"], weight: ["500", "600"], display: "swap" });

const poppins = Poppins({ subsets: ["latin"], weight: ["500", "700"], display: "swap", preload: false });
const montserrat = Montserrat({ subsets: ["latin"], weight: ["500", "700"], display: "swap", preload: false });
const lora = Lora({ subsets: ["latin"], weight: ["500", "700"], display: "swap", preload: false });
const spaceGrotesk = Space_Grotesk({ subsets: ["latin"], weight: ["500", "700"], display: "swap", preload: false });
const robotoSlab = Roboto_Slab({ subsets: ["latin"], weight: ["500", "700"], display: "swap", preload: false });
const cormorant = Cormorant_Garamond({ subsets: ["latin"], weight: ["500", "700"], display: "swap", preload: false });

export type CardFont = {
  label: string;
  family: string;
  nameWeight: number;
  bodyWeight: number;
  className: string;
};

export const CARD_FONTS: Record<CardFontKey, CardFont> = {
  modern: { label: "Modern", family: modern.style.fontFamily, nameWeight: 700, bodyWeight: 500, className: modern.className },
  classic: { label: "Classic", family: classic.style.fontFamily, nameWeight: 700, bodyWeight: 500, className: classic.className },
  friendly: { label: "Friendly", family: friendly.style.fontFamily, nameWeight: 800, bodyWeight: 600, className: friendly.className },
  compact: { label: "Compact", family: compact.style.fontFamily, nameWeight: 600, bodyWeight: 500, className: compact.className },
  poppins: { label: "Poppins", family: poppins.style.fontFamily, nameWeight: 700, bodyWeight: 500, className: poppins.className },
  montserrat: { label: "Montserrat", family: montserrat.style.fontFamily, nameWeight: 700, bodyWeight: 500, className: montserrat.className },
  lora: { label: "Lora", family: lora.style.fontFamily, nameWeight: 700, bodyWeight: 500, className: lora.className },
  spacegrotesk: { label: "Grotesk", family: spaceGrotesk.style.fontFamily, nameWeight: 700, bodyWeight: 500, className: spaceGrotesk.className },
  robotoslab: { label: "Slab", family: robotoSlab.style.fontFamily, nameWeight: 700, bodyWeight: 500, className: robotoSlab.className },
  cormorant: { label: "Elegant", family: cormorant.style.fontFamily, nameWeight: 700, bodyWeight: 500, className: cormorant.className },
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