import { createClient } from "@/lib/supabase";

// Standard bank card (CR80): 85.6 x 54 mm. At 300 dpi that is 1012 x 638 pixels.
export const CARD_WIDTH = 1012;
export const CARD_HEIGHT = 638;

// The QR code always points to the live site, whichever page draws the card
export const SITE_URL = "https://www.vibelink.name.ng";

// ---------- Card types ----------

export const CARD_TIERS = ["essential", "premium"] as const;
export type CardTier = (typeof CARD_TIERS)[number];

export const TIER_LABELS: Record<CardTier, string> = {
  essential: "Essential",
  premium: "Premium",
};

// ---------- Layouts ----------

// The layouts a customer can pick today: 3 on Essential, all 30 on Premium.
// PREMIUM_LAYOUTS is the Premium-only part of that list, so the Premium
// picker shows LAYOUTS (Essential layouts included).
export const ESSENTIAL_LAYOUTS = ["classic", "centered", "executive"] as const;
export const PREMIUM_LAYOUTS = [
  "split",
  "stripe",
  "frame",
  "mirror",
  "spotlight",
  "wave",
  "panel",
  "ribbon",
  "ripple",
  "corners",
  "arch",
  "orbit",
  "monogram",
  "sidebar",
  "topbanner",
  "horizon",
  "crest",
  "duotone",
  "chevron",
  "laurel",
  "sweepwave",
  "cornercurve",
  "elegant",
  "bottomwaves",
  "chevronpanel",
  "curveduo",
  "hexagon",
] as const;
export const LAYOUTS = [...ESSENTIAL_LAYOUTS, ...PREMIUM_LAYOUTS] as const;
export type SelectableLayout = (typeof LAYOUTS)[number];

// Layouts that are no longer offered in the picker. Designs already saved
// with one of these must keep rendering and re-saving exactly as they are,
// so they stay in the type, the renderer and the database check.
export const LEGACY_LAYOUTS = [
  "bold",
  "minimal",
  "banner",
  "dots",
  "badge",
  "fade",
  "duo",
  "swiss",
  "slash",
  "mesh",
  "luxe",
  "facets",
  "pinstripe",
  "column",
  "halftone",
  "keyline",
  "scallop",
  "goldcurve",
] as const;
export type LegacyLayout = (typeof LEGACY_LAYOUTS)[number];

export const ALL_LAYOUTS = [...LAYOUTS, ...LEGACY_LAYOUTS] as const;
export type CardLayout = (typeof ALL_LAYOUTS)[number];

// Covers every layout id, selectable and legacy, so the admin print queue
// can still name a saved design that uses a retired layout.
export const LAYOUT_LABELS: Record<CardLayout, string> = {
  classic: "Classic",
  centered: "Centered",
  executive: "Executive",
  split: "Split",
  stripe: "Stripe",
  frame: "Frame",
  mirror: "Mirror",
  spotlight: "Spotlight",
  wave: "Wave",
  panel: "Reverse Split",
  ribbon: "Ribbon",
  ripple: "Ripple",
  corners: "Corners",
  swiss: "Swiss",
  slash: "Slash",
  arch: "Arch",
  orbit: "Orbit",
  mesh: "Mesh",
  luxe: "Luxe",
  monogram: "Monogram",
  sidebar: "Sidebar",
  topbanner: "Top Banner",
  horizon: "Horizon",
  facets: "Facets",
  pinstripe: "Pinstripe",
  crest: "Crest",
  duotone: "Duotone",
  column: "Column",
  halftone: "Halftone",
  chevron: "Chevron",
  laurel: "Laurel",
  keyline: "Keyline",
  sweepwave: "Sweep Wave",
  scallop: "Scallop Edge",
  goldcurve: "Gold Curve",
  cornercurve: "Corner Curve",
  elegant: "Elegant Split",
  bottomwaves: "Bottom Waves",
  chevronpanel: "Chevron Panel",
  curveduo: "Curve Duo",
  hexagon: "Hexagon Frame",
  bold: "Bold",
  minimal: "Minimal",
  banner: "Banner",
  dots: "Dots",
  badge: "Badge",
  fade: "Fade",
  duo: "Duo",
};
export const ALL_LAYOUT_LABELS = LAYOUT_LABELS;

// ---------- Fonts ----------

export const ESSENTIAL_FONTS = ["modern", "classic", "friendly", "compact"] as const;
export const PREMIUM_FONTS = [
  "poppins",
  "montserrat",
  "lora",
  "spacegrotesk",
  "robotoslab",
  "cormorant",
] as const;
export const FONT_KEYS = [...ESSENTIAL_FONTS, ...PREMIUM_FONTS] as const;
export type CardFontKey = (typeof FONT_KEYS)[number];

// ---------- Colours ----------

// Essential: two card colours and six accents
export const ESSENTIAL_BACKGROUNDS = [
  { label: "Dark", hex: "#182D3A" },
  { label: "Light", hex: "#FBF8F0" },
] as const;

export const ESSENTIAL_ACCENTS = [
  { label: "Gold", hex: "#C9A227" },
  { label: "Teal", hex: "#2A9D8F" },
  { label: "Coral", hex: "#E76F51" },
  { label: "Sky", hex: "#3B82C4" },
  { label: "Violet", hex: "#7C5CBF" },
  { label: "Rose", hex: "#D6457E" },
] as const;

// Premium: a colour grid for the whole card, and one for the accent
export const BG_SWATCHES: string[] = [
  "#FFFFFF", "#FBF8F0", "#F3EDE0", "#ECEFF1", "#D8DEE3", "#B8C2CC",
  "#7A8794", "#4B5A66", "#2B3C48", "#182D3A", "#0F1B24", "#000000",
  "#FFF4D6", "#F6D58E", "#C9A227", "#E76F51", "#B5452B", "#7A2E1F",
  "#DFF3EE", "#7FCFC1", "#2A9D8F", "#1D6F66", "#124A45", "#0B2E2B",
  "#DCEBFA", "#8DB8E6", "#3B82C4", "#24508A", "#7C5CBF", "#46317A",
  "#FBE0EA", "#F08CB0", "#D6457E", "#8E1F4E", "#2F4F3A", "#5C4033",
];

export const ACCENT_SWATCHES: string[] = [
  "#C9A227", "#E0B84A", "#E76F51", "#B5452B", "#D6457E", "#8E1F4E",
  "#7C5CBF", "#46317A", "#6366F1", "#3B82C4", "#24508A", "#06B6D4",
  "#2A9D8F", "#1D6F66", "#14B8A6", "#4CAF50", "#2E7D32", "#F59E0B",
  "#EC4899", "#182D3A", "#0F1B24", "#5B6B75", "#B8C2CC", "#FFFFFF",
];

// Choices offered for the name, title and company text colours. The customer
// can also pick any colour, or leave a line on Auto (the readable colour
// picked from the card background).
export const TEXT_SWATCHES: string[] = [
  "#000000", "#182D3A", "#FFFFFF", "#F8F4E9", "#C9A227", "#E0B84A",
  "#2A9D8F", "#1D6F66", "#4CAF50", "#2E7D32", "#3B82C4", "#24508A",
  "#7C5CBF", "#46317A", "#D6457E", "#8E1F4E", "#E76F51", "#B5452B",
];

// "#abc", "abc", "#aabbcc" all become "#AABBCC". Anything else is rejected.
export function normalizeHex(value: string | null | undefined): string | null {
  if (!value) return null;
  let v = value.trim().replace(/^#/, "");
  if (/^[0-9a-fA-F]{3}$/.test(v)) {
    v = v
      .split("")
      .map((c) => c + c)
      .join("");
  }
  if (!/^[0-9a-fA-F]{6}$/.test(v)) return null;
  return `#${v.toUpperCase()}`;
}

function channel(value: number): number {
  const c = value / 255;
  return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

export function hexToRgb(hex: string): [number, number, number] {
  const h = normalizeHex(hex) ?? "#000000";
  return [
    parseInt(h.slice(1, 3), 16),
    parseInt(h.slice(3, 5), 16),
    parseInt(h.slice(5, 7), 16),
  ];
}

export function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

export function contrastRatio(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  const hi = Math.max(la, lb);
  const lo = Math.min(la, lb);
  return (hi + 0.05) / (lo + 0.05);
}

const INK = "#182D3A";
const PAPER = "#F8F4E9";
const WHITE = "#FFFFFF";
const BLACK = "#000000";

// The automatic text colour is picked here, so this is the guard that keeps
// every colour combination readable when no per-field colour is chosen. The
// brand ink/paper is kept wherever it already reaches 7:1; on mid-tone
// colours where it cannot, pure black/white takes over (the best of the four
// is used, which is at least 5:1 on every swatch and usually 7:1 or more).
function bestText(bg: string): string {
  const brand = contrastRatio(bg, INK) >= contrastRatio(bg, PAPER) ? INK : PAPER;
  if (contrastRatio(bg, brand) >= 7) return brand;
  const strongest = [INK, PAPER, WHITE, BLACK].reduce((best, candidate) =>
    contrastRatio(bg, candidate) > contrastRatio(bg, best) ? candidate : best
  );
  return contrastRatio(bg, strongest) > contrastRatio(bg, brand) ? strongest : brand;
}

// The colour a translucent layer of `fg` over `bg` actually looks like
export function blendHex(fg: string, bg: string, alpha: number): string {
  const f = hexToRgb(fg);
  const b = hexToRgb(bg);
  const mixed = f.map((value, i) => Math.round(value * alpha + b[i] * (1 - alpha)));
  return `#${mixed.map((value) => value.toString(16).padStart(2, "0")).join("")}`.toUpperCase();
}

// The text colour that stays readable on any card colour the customer picks
export function cardPalette(bg: string): {
  text: string;
  muted: string;
  border: string;
  lightBg: boolean;
} {
  const text = bestText(bg);
  const darkText = text === INK || text === BLACK;
  // Muted text starts at the usual soft alpha and firms up until it reaches
  // 4.5:1 against the background, so small lines stay readable on mid-tones.
  let alpha = darkText ? 0.92 : 0.94;
  while (alpha < 1 && contrastRatio(blendHex(text, bg, alpha), bg) < 4.5) {
    alpha = Math.round((alpha + 0.01) * 100) / 100;
  }
  const [r, g, b] = hexToRgb(text);
  return {
    text,
    muted: `rgba(${r}, ${g}, ${b}, ${alpha})`,
    border: darkText ? "rgba(24, 45, 58, 0.16)" : "rgba(255, 255, 255, 0.16)",
    lightBg: luminance(bg) > 0.7,
  };
}

// Text colour to use on top of the accent colour. Ink/white is kept wherever
// it reaches 4.5:1; black steps in on the accents where neither does, which
// guarantees at least 4.5:1 on any accent (black or white always clears it).
export function onColor(hex: string): string {
  const brand = contrastRatio(hex, INK) >= contrastRatio(hex, WHITE) ? INK : WHITE;
  if (contrastRatio(hex, brand) >= 4.5) return brand;
  return contrastRatio(hex, BLACK) > contrastRatio(hex, brand) ? BLACK : brand;
}

// ---------- Text and logo limits ----------

export const TEXT_LIMITS = { name: 40, title: 50, company: 50 } as const;

// How much bigger or smaller the name, title and company can be made
export const TEXT_SCALE_MIN = 0.8;
export const TEXT_SCALE_MAX = 1.3;

export function clampTextScale(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.min(TEXT_SCALE_MAX, Math.max(TEXT_SCALE_MIN, value));
}

// About 280 KB of picture data once it is stored as text
export const LOGO_MAX_CHARS = 380000;

// ---------- The design ----------

export type CardDesign = {
  tier: CardTier;
  layout: CardLayout;
  font: CardFontKey;
  bgColor: string; // "#RRGGBB"
  accent: string; // "#RRGGBB"
  displayName: string;
  title: string;
  company: string;
  showCompany: boolean;
  // Size of the name, title and company text, 0.8 to 1.3 (1 is the usual size)
  textScale: number;
  // Colour of each front text line, "#RRGGBB", or null for Auto (the readable
  // colour picked from whatever sits behind that line)
  nameColor: string | null;
  titleColor: string | null;
  companyColor: string | null;
  // Premium only
  logoData: string | null;
  logoX: number; // centre of the logo, 0 to 1 across the card
  logoY: number; // centre of the logo, 0 to 1 down the card
  logoScale: number; // logo width as a share of the card width
  // Premium only: show the logo on the front, the back, or both
  frontLogoShow: boolean;
  // Premium only: the same logo on the back with its own position and size
  backLogoShow: boolean;
  backLogoX: number;
  backLogoY: number;
  backLogoScale: number;
};

export function defaultDesign(seed: {
  name?: string | null;
  title?: string | null;
  company?: string | null;
}): CardDesign {
  return {
    tier: "essential",
    layout: "classic",
    font: "modern",
    bgColor: "#FBF8F0",
    accent: "#2A9D8F",
    displayName: (seed.name ?? "").slice(0, TEXT_LIMITS.name),
    title: (seed.title ?? "").slice(0, TEXT_LIMITS.title),
    company: (seed.company ?? "").slice(0, TEXT_LIMITS.company),
    showCompany: true,
    textScale: 1,
    nameColor: null,
    titleColor: null,
    companyColor: null,
    logoData: null,
    logoX: 0.2,
    logoY: 0.22,
    logoScale: 0.16,
    frontLogoShow: true,
    backLogoShow: false,
    backLogoX: 0.5,
    backLogoY: 0.4,
    backLogoScale: 0.2,
  };
}

function inList(list: readonly string[], value: string): boolean {
  return list.includes(value);
}

// Brings a design back inside the rules of a tier (used when someone moves from Premium to Essential)
export function coerceToTier(design: CardDesign, tier: CardTier): CardDesign {
  if (tier === "premium") return { ...design, tier };

  const essentialBackgrounds = ESSENTIAL_BACKGROUNDS.map((b) => b.hex as string);
  const essentialAccents = ESSENTIAL_ACCENTS.map((a) => a.hex as string);

  return {
    ...design,
    tier,
    // "bold" was an Essential layout before it was retired, so a saved
    // Essential design using it keeps it instead of being redrawn.
    layout:
      inList(ESSENTIAL_LAYOUTS, design.layout) || design.layout === "bold"
        ? design.layout
        : "classic",
    font: inList(ESSENTIAL_FONTS, design.font) ? design.font : "modern",
    bgColor: essentialBackgrounds.includes(design.bgColor)
      ? design.bgColor
      : luminance(design.bgColor) > 0.5
        ? "#FBF8F0"
        : "#182D3A",
    accent: essentialAccents.includes(design.accent) ? design.accent : "#2A9D8F",
    logoData: null,
    frontLogoShow: true,
    backLogoShow: false,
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

function num(value: unknown, fallback: number): number {
  const n = typeof value === "string" ? Number(value) : value;
  return typeof n === "number" && Number.isFinite(n) ? n : fallback;
}

// Turns a card_designs-shaped row (snake_case columns) into a CardDesign.
// Also used for prepared card designs stored as jsonb with the same keys.
export function cardDesignFromRow(row: Record<string, unknown>): CardDesign {
  const logoData = typeof row.logo_data === "string" && row.logo_data ? row.logo_data : null;
  return {
    tier: pick(row.tier, CARD_TIERS, "essential"),
    layout: pick(row.layout, ALL_LAYOUTS, "classic"),
    font: pick(row.font, FONT_KEYS, "modern"),
    bgColor: normalizeHex(typeof row.bg_color === "string" ? row.bg_color : null) ?? "#FBF8F0",
    accent: normalizeHex(typeof row.accent_color === "string" ? row.accent_color : null) ?? "#2A9D8F",
    displayName: typeof row.display_name === "string" ? row.display_name : "",
    title: typeof row.title === "string" ? row.title : "",
    company: typeof row.company === "string" ? row.company : "",
    showCompany: row.show_company !== false,
    textScale: clampTextScale(num(row.text_scale, 1)),
    nameColor: normalizeHex(typeof row.name_color === "string" ? row.name_color : null),
    titleColor: normalizeHex(typeof row.title_color === "string" ? row.title_color : null),
    companyColor: normalizeHex(typeof row.company_color === "string" ? row.company_color : null),
    logoData,
    logoX: num(row.logo_x, 0.2),
    logoY: num(row.logo_y, 0.22),
    logoScale: num(row.logo_scale, 0.16),
    frontLogoShow: row.front_logo_show !== false,
    backLogoShow: row.back_logo_show === true && logoData !== null,
    backLogoX: num(row.back_logo_x, 0.5),
    backLogoY: num(row.back_logo_y, 0.4),
    backLogoScale: num(row.back_logo_scale, 0.2),
  };
}

export async function getMyCardDesign(): Promise<CardDesign | null> {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("get_my_card_design");

  if (error) {
    console.error("Error loading card design:", error);
    return null;
  }
  if (!data || typeof data !== "object") return null;

  return cardDesignFromRow(data as Record<string, unknown>);
}

export async function saveMyCardDesign(
  design: CardDesign
): Promise<{ success: boolean; error?: string }> {
  const supabase = createClient();
  const premium = design.tier === "premium";
  const logo = premium ? design.logoData : null;

  const params = {
    p_tier: design.tier,
    p_layout: design.layout,
    p_font: design.font,
    p_bg_color: design.bgColor,
    p_accent_color: design.accent,
    p_name: design.displayName,
    p_title: design.title,
    p_company: design.company,
    p_show_company: design.showCompany,
    p_logo_data: logo,
    p_logo_x: Number(design.logoX.toFixed(4)),
    p_logo_y: Number(design.logoY.toFixed(4)),
    p_logo_scale: Number(design.logoScale.toFixed(4)),
    p_front_logo_show: design.frontLogoShow,
    p_back_logo_show: logo !== null && design.backLogoShow,
    p_back_logo_x: Number(design.backLogoX.toFixed(4)),
    p_back_logo_y: Number(design.backLogoY.toFixed(4)),
    p_back_logo_scale: Number(design.backLogoScale.toFixed(4)),
  };

  const missingFunction = (e: { code?: string; message?: string } | null) =>
    !!e &&
    (e.code === "PGRST202" ||
      e.code === "42883" ||
      /p_text_scale|p_name_color|p_title_color|p_company_color|Could not find the function/i.test(
        e.message ?? ""
      ));

  let { error } = await supabase.rpc("save_my_card_design", {
    ...params,
    p_text_scale: Number(clampTextScale(design.textScale).toFixed(2)),
    p_name_color: normalizeHex(design.nameColor),
    p_title_color: normalizeHex(design.titleColor),
    p_company_color: normalizeHex(design.companyColor),
  });

  // Until supabase/card-designs-text-colors.sql has been run, the database
  // only knows the save function without the text colours. Save everything
  // else through that one instead of failing; the colours start saving as
  // soon as the SQL has run.
  if (missingFunction(error)) {
    ({ error } = await supabase.rpc("save_my_card_design", {
      ...params,
      p_text_scale: Number(clampTextScale(design.textScale).toFixed(2)),
    }));
  }

  // Older still: no text size either (card-designs-text-scale.sql not run).
  if (missingFunction(error)) {
    ({ error } = await supabase.rpc("save_my_card_design", params));
  }

  if (error) {
    console.error("Error saving card design:", error);
    return { success: false, error: error.message };
  }
  return { success: true };
}
