import { createClient } from "@/lib/supabase";

// Standard bank card (CR80): 85.6 x 54 mm. At 300 dpi that is 1012 x 638 pixels.
export const CARD_WIDTH = 1012;
export const CARD_HEIGHT = 638;

// The QR code always points to the live site, whichever page draws the card
export const SITE_URL = "https://www.vibelink.name.ng";

export const THEMES = ["light", "dark"] as const;
export const LAYOUTS = ["classic", "centered", "bold"] as const;
export const FONT_KEYS = ["modern", "classic", "friendly", "compact"] as const;
export const ACCENT_KEYS = ["gold", "teal", "coral", "sky", "violet", "rose"] as const;

export type CardTheme = (typeof THEMES)[number];
export type CardLayout = (typeof LAYOUTS)[number];
export type CardFontKey = (typeof FONT_KEYS)[number];
export type CardAccent = (typeof ACCENT_KEYS)[number];

export const THEME_LABELS: Record<CardTheme, string> = {
  light: "Light",
  dark: "Dark",
};

export const LAYOUT_LABELS: Record<CardLayout, string> = {
  classic: "Classic",
  centered: "Centered",
  bold: "Bold",
};

// onAccent is the text colour used on top of the accent colour
export const ACCENTS: Record<CardAccent, { label: string; hex: string; onAccent: string }> = {
  gold: { label: "Gold", hex: "#C9A227", onAccent: "#182D3A" },
  teal: { label: "Teal", hex: "#2A9D8F", onAccent: "#0F2A33" },
  coral: { label: "Coral", hex: "#E76F51", onAccent: "#182D3A" },
  sky: { label: "Sky", hex: "#3B82C4", onAccent: "#FFFFFF" },
  violet: { label: "Violet", hex: "#7C5CBF", onAccent: "#FFFFFF" },
  rose: { label: "Rose", hex: "#D6457E", onAccent: "#FFFFFF" },
};

export const THEME_COLORS: Record<
  CardTheme,
  { bg: string; text: string; muted: string; border: string }
> = {
  dark: { bg: "#182D3A", text: "#F8F4E9", muted: "rgba(248, 244, 233, 0.72)", border: "rgba(255,255,255,0.12)" },
  light: { bg: "#FBF8F0", text: "#182D3A", muted: "#5B6B75", border: "rgba(24, 45, 58, 0.14)" },
};

export const TEXT_LIMITS = { name: 40, title: 50, company: 50 } as const;

export type CardDesign = {
  theme: CardTheme;
  layout: CardLayout;
  font: CardFontKey;
  accent: CardAccent;
  displayName: string;
  title: string;
  company: string;
  showCompany: boolean;
};

export function defaultDesign(seed: {
  name?: string | null;
  title?: string | null;
  company?: string | null;
}): CardDesign {
  return {
    theme: "dark",
    layout: "classic",
    font: "modern",
    accent: "gold",
    displayName: (seed.name ?? "").slice(0, TEXT_LIMITS.name),
    title: (seed.title ?? "").slice(0, TEXT_LIMITS.title),
    company: (seed.company ?? "").slice(0, TEXT_LIMITS.company),
    showCompany: true,
  };
}

// The address printed as a QR code. ?src=qr lets profile activity count these scans.
export function cardQrUrl(username: string): string {
  return `${SITE_URL}/u/${username}?src=qr`;
}

function pick<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === "string" && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : fallback;
}

export async function getMyCardDesign(): Promise<CardDesign | null> {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("get_my_card_design");

  if (error) {
    console.error("Error loading card design:", error);
    return null;
  }
  if (!data || typeof data !== "object") return null;

  const row = data as Record<string, unknown>;
  return {
    theme: pick(row.theme, THEMES, "dark"),
    layout: pick(row.layout, LAYOUTS, "classic"),
    font: pick(row.font, FONT_KEYS, "modern"),
    accent: pick(row.accent, ACCENT_KEYS, "gold"),
    displayName: typeof row.display_name === "string" ? row.display_name : "",
    title: typeof row.title === "string" ? row.title : "",
    company: typeof row.company === "string" ? row.company : "",
    showCompany: row.show_company !== false,
  };
}

export async function saveMyCardDesign(
  design: CardDesign
): Promise<{ success: boolean; error?: string }> {
  const supabase = createClient();
  const { error } = await supabase.rpc("save_my_card_design", {
    p_theme: design.theme,
    p_layout: design.layout,
    p_font: design.font,
    p_accent: design.accent,
    p_name: design.displayName,
    p_title: design.title,
    p_company: design.company,
    p_show_company: design.showCompany,
  });

  if (error) {
    console.error("Error saving card design:", error);
    return { success: false, error: error.message };
  }
  return { success: true };
}