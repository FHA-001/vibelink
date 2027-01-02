// Multi-design order cart: one customer can order several different
// designs (all their own) in ONE order, with one delivery fee.
//
// The cart lives in localStorage as full CardDesign snapshots, so it
// survives signing in and designing the next card. This module is also
// the server-side validation for those designs: the orders API imports
// validateDesignInput/designToSnapshot from here. It must stay free of
// browser-only work at module load (localStorage is only touched inside
// the cart functions, guarded), and CardDesign is a type-only import so
// the supabase browser client in lib/card-design never reaches the
// server bundle.

import type { CardDesign } from "./card-design";
import { SINGLE_TIER_MAX_CARDS } from "./partner-orders";

export type OrderCartLine = {
  id: string;
  design: CardDesign;
  quantity: number;
};

export const MAX_CART_LINES = 8;
export const MAX_LINE_QUANTITY = SINGLE_TIER_MAX_CARDS; // 4 copies per design
export const MAX_CART_CARDS = MAX_CART_LINES * MAX_LINE_QUANTITY; // 32

const STORAGE_KEY = "vibelink-order-cart-v1";

// ---------- Design rules (mirrors lib/card-design.ts) ----------
//
// Hardcoded on purpose: importing the runtime lists from card-design
// would pull the supabase browser client into the orders API route.
// Keep these in step when layouts/fonts change there.

const ESSENTIAL_LAYOUTS = ["classic", "centered", "executive"];
// Hidden from the picker but still renderable, so old saved designs and
// carts holding them must keep ordering fine.
const LEGACY_LAYOUTS = [
  "bold", "minimal", "banner", "dots", "badge", "fade", "duo",
  "swiss", "slash", "mesh", "luxe", "facets", "pinstripe",
  "column", "halftone", "keyline", "scallop", "goldcurve",
];
// All 30 selectable layouts (3 Essential + 27 Premium-only), mirroring
// LAYOUTS in lib/card-design.ts.
const SELECTABLE_LAYOUTS = [
  ...ESSENTIAL_LAYOUTS,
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
];
const KNOWN_LAYOUTS = [...SELECTABLE_LAYOUTS, ...LEGACY_LAYOUTS];

const ESSENTIAL_FONTS = ["modern", "classic", "friendly", "compact"];
const PREMIUM_FONTS = [
  ...ESSENTIAL_FONTS,
  "poppins",
  "montserrat",
  "lora",
  "spacegrotesk",
  "robotoslab",
  "cormorant",
];

const ESSENTIAL_BACKGROUNDS = ["#182D3A", "#FBF8F0"];
const ESSENTIAL_ACCENTS = ["#C9A227", "#2A9D8F", "#E76F51", "#3B82C4", "#7C5CBF", "#D6457E"];

const TEXT_LIMITS = { name: 40, title: 50, company: 50 };
const TEXT_SCALE_MIN = 0.8;
const TEXT_SCALE_MAX = 1.3;
const LOGO_MAX_CHARS = 380000;
const LOGO_DATA_RE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
const LOGO_SCALE_MIN = 0.05;
const LOGO_SCALE_MAX = 0.5;

function normalizeHex(value: unknown): string | null {
  if (typeof value !== "string") return null;
  let v = value.trim().replace(/^#/, "");
  if (/^[0-9a-fA-F]{3}$/.test(v)) v = v.split("").map((c) => c + c).join("");
  if (!/^[0-9a-fA-F]{6}$/.test(v)) return null;
  return `#${v.toUpperCase()}`;
}

function cleanText(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const cleaned = value.replace(/[\u0000-\u001f\u007f]/g, "").trim();
  if (cleaned.length > max) return null;
  return cleaned;
}

function finiteNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

export type DesignValidation =
  | { ok: true; design: CardDesign }
  | { ok: false; error: string };

/**
 * Thoroughly validate an untrusted design (cart line from the browser)
 * and rebuild it from whitelisted fields only. Tier rules are enforced
 * here, not trusted from the client: Essential gets only its layouts,
 * fonts and colours and never a logo; Premium gets any layout/font/
 * colour and may carry a logo.
 */
export function validateDesignInput(value: unknown): DesignValidation {
  const fail = (error: string): DesignValidation => ({ ok: false, error });
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return fail("One of the card designs is missing");
  }
  const row = value as Record<string, unknown>;

  const tier = row.tier;
  if (tier !== "essential" && tier !== "premium") {
    return fail("Choose Essential or Premium for each design");
  }
  const premium = tier === "premium";

  const layout = typeof row.layout === "string" ? row.layout : "";
  if (premium) {
    if (!KNOWN_LAYOUTS.includes(layout)) {
      return fail("One design has an unknown layout");
    }
  } else if (!ESSENTIAL_LAYOUTS.includes(layout) && layout !== "bold") {
    // "bold" is the legacy Essential layout: hidden from the picker,
    // still orderable for designs saved with it.
    return fail("That layout is Premium only");
  }

  const font = typeof row.font === "string" ? row.font : "";
  if (!(premium ? PREMIUM_FONTS : ESSENTIAL_FONTS).includes(font)) {
    return fail(premium ? "One design has an unknown font" : "That font is Premium only");
  }

  const bgColor = normalizeHex(row.bgColor);
  const accent = normalizeHex(row.accent);
  if (!bgColor || !accent) return fail("One design has an invalid colour");
  if (!premium) {
    if (!ESSENTIAL_BACKGROUNDS.includes(bgColor)) {
      return fail("That card colour is Premium only");
    }
    if (!ESSENTIAL_ACCENTS.includes(accent)) {
      return fail("That accent colour is Premium only");
    }
  }

  const displayName = cleanText(row.displayName, TEXT_LIMITS.name);
  if (!displayName) return fail("Add the name for every card design");
  const title = cleanText(row.title ?? "", TEXT_LIMITS.title);
  const company = cleanText(row.company ?? "", TEXT_LIMITS.company);
  if (title === null || company === null) {
    return fail("One design has text that is too long");
  }
  if (typeof row.showCompany !== "boolean") {
    return fail("One design is incomplete");
  }

  const textScaleRaw = finiteNumber(row.textScale);
  if (textScaleRaw === null) return fail("One design is incomplete");
  const textScale = clamp(textScaleRaw, TEXT_SCALE_MIN, TEXT_SCALE_MAX);

  const textColour = (v: unknown): string | null | undefined =>
    v === null || v === undefined ? null : normalizeHex(v) ?? undefined;
  const nameColor = textColour(row.nameColor);
  const titleColor = textColour(row.titleColor);
  const companyColor = textColour(row.companyColor);
  if (nameColor === undefined || titleColor === undefined || companyColor === undefined) {
    return fail("One design has an invalid text colour");
  }

  // Logo: Premium only, capped, image data URL only.
  let logoData: string | null = null;
  if (row.logoData !== null && row.logoData !== undefined) {
    if (!premium) return fail("A logo on the card is Premium only");
    if (
      typeof row.logoData !== "string" ||
      row.logoData.length > LOGO_MAX_CHARS ||
      !LOGO_DATA_RE.test(row.logoData)
    ) {
      return fail("One design has an invalid logo");
    }
    logoData = row.logoData;
  }

  const position = (v: unknown, fallback: number): number | null => {
    if (v === undefined) return fallback;
    const n = finiteNumber(v);
    return n === null ? null : clamp(n, 0, 1);
  };
  const logoSize = (v: unknown, fallback: number): number | null => {
    if (v === undefined) return fallback;
    const n = finiteNumber(v);
    return n === null ? null : clamp(n, LOGO_SCALE_MIN, LOGO_SCALE_MAX);
  };
  const logoX = position(row.logoX, 0.2);
  const logoY = position(row.logoY, 0.22);
  const logoScale = logoSize(row.logoScale, 0.16);
  const backLogoX = position(row.backLogoX, 0.5);
  const backLogoY = position(row.backLogoY, 0.4);
  const backLogoScale = logoSize(row.backLogoScale, 0.2);
  if (
    logoX === null || logoY === null || logoScale === null ||
    backLogoX === null || backLogoY === null || backLogoScale === null
  ) {
    return fail("One design has an invalid logo position");
  }
  if (
    (row.frontLogoShow !== undefined && typeof row.frontLogoShow !== "boolean") ||
    (row.backLogoShow !== undefined && typeof row.backLogoShow !== "boolean")
  ) {
    return fail("One design is incomplete");
  }

  return {
    ok: true,
    design: {
      tier,
      layout: layout as CardDesign["layout"],
      font: font as CardDesign["font"],
      bgColor,
      accent,
      displayName,
      title,
      company,
      showCompany: row.showCompany,
      textScale,
      nameColor,
      titleColor,
      companyColor,
      logoData,
      logoX,
      logoY,
      logoScale,
      frontLogoShow: row.frontLogoShow !== false,
      backLogoShow: logoData !== null && row.backLogoShow === true,
      backLogoX,
      backLogoY,
      backLogoScale,
    },
  };
}

/**
 * Snake_case snapshot for order_cards.design / orders.design_snapshot:
 * the same shape as a card_designs row (and cardDesignToJson in
 * lib/prepared-cards), so cardDesignFromRow parses it for printing.
 */
export function designToSnapshot(design: CardDesign): Record<string, unknown> {
  const logo = design.tier === "premium" ? design.logoData : null;
  return {
    tier: design.tier,
    layout: design.layout,
    font: design.font,
    bg_color: design.bgColor,
    accent_color: design.accent,
    display_name: design.displayName,
    title: design.title,
    company: design.company,
    show_company: design.showCompany,
    logo_data: logo,
    logo_x: Number(design.logoX.toFixed(4)),
    logo_y: Number(design.logoY.toFixed(4)),
    logo_scale: Number(design.logoScale.toFixed(4)),
    front_logo_show: design.frontLogoShow,
    back_logo_show: logo !== null && design.backLogoShow,
    back_logo_x: Number(design.backLogoX.toFixed(4)),
    back_logo_y: Number(design.backLogoY.toFixed(4)),
    back_logo_scale: Number(design.backLogoScale.toFixed(4)),
    text_scale: Number(design.textScale.toFixed(2)),
    name_color: design.nameColor,
    title_color: design.titleColor,
    company_color: design.companyColor,
  };
}

// ---------- The localStorage cart ----------

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

function isCartLine(value: unknown): value is OrderCartLine {
  if (!value || typeof value !== "object") return false;
  const line = value as Record<string, unknown>;
  return (
    typeof line.id === "string" &&
    line.id.length > 0 &&
    typeof line.quantity === "number" &&
    Number.isInteger(line.quantity) &&
    line.quantity >= 1 &&
    line.quantity <= MAX_LINE_QUANTITY &&
    validateDesignInput(line.design).ok
  );
}

/** Current cart lines; invalid or stale entries are dropped, never thrown. */
export function readCart(): OrderCartLine[] {
  const store = storage();
  if (!store) return [];
  try {
    const raw = store.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isCartLine).slice(0, MAX_CART_LINES);
  } catch {
    return [];
  }
}

function writeCart(lines: OrderCartLine[]): boolean {
  const store = storage();
  if (!store) return false;
  try {
    if (lines.length === 0) store.removeItem(STORAGE_KEY);
    else store.setItem(STORAGE_KEY, JSON.stringify(lines));
    return true;
  } catch {
    // Quota: several logo designs can exceed localStorage. The caller
    // tells the customer instead of silently losing the design.
    return false;
  }
}

export type AddToCartResult =
  | { ok: true; lines: OrderCartLine[]; merged: boolean }
  | { ok: false; error: string; lines: OrderCartLine[] };

/**
 * Add a design to the order. Adding the exact same design again bumps
 * its quantity (up to the per-design cap) instead of a duplicate line.
 */
export function addToCart(design: CardDesign, quantity = 1): AddToCartResult {
  const lines = readCart();
  const qty = clamp(Math.trunc(quantity) || 1, 1, MAX_LINE_QUANTITY);
  const fingerprint = JSON.stringify(design);
  const existing = lines.find((line) => JSON.stringify(line.design) === fingerprint);
  if (existing) {
    if (existing.quantity >= MAX_LINE_QUANTITY) {
      return {
        ok: false,
        error: `That design is already in your order ${MAX_LINE_QUANTITY} times, the most per design.`,
        lines,
      };
    }
    const next = lines.map((line) =>
      line.id === existing.id
        ? { ...line, quantity: Math.min(MAX_LINE_QUANTITY, line.quantity + qty) }
        : line,
    );
    if (!writeCart(next)) return { ok: false, error: STORAGE_ERROR, lines };
    return { ok: true, lines: next, merged: true };
  }
  if (lines.length >= MAX_CART_LINES) {
    return {
      ok: false,
      error: `One order can hold up to ${MAX_CART_LINES} different designs. Please check out or remove a design first.`,
      lines,
    };
  }
  const id =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `line-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  const next = [...lines, { id, design, quantity: qty }];
  if (!writeCart(next)) return { ok: false, error: STORAGE_ERROR, lines };
  return { ok: true, lines: next, merged: false };
}

const STORAGE_ERROR =
  "We could not save that design in this browser. If it has a large logo, remove a design from your order and try again.";

export function removeFromCart(id: string): OrderCartLine[] {
  const next = readCart().filter((line) => line.id !== id);
  writeCart(next);
  return next;
}

export function updateCartQuantity(id: string, quantity: number): OrderCartLine[] {
  const qty = clamp(Math.trunc(quantity) || 1, 1, MAX_LINE_QUANTITY);
  const next = readCart().map((line) =>
    line.id === id ? { ...line, quantity: qty } : line,
  );
  writeCart(next);
  return next;
}

export function clearCart(): void {
  writeCart([]);
}

/** Number of different designs in the order (what the badge shows). */
export function cartDesignCount(lines: OrderCartLine[] = readCart()): number {
  return lines.length;
}

/** Total cards across all designs. */
export function cartCardCount(lines: OrderCartLine[] = readCart()): number {
  return lines.reduce((sum, line) => sum + line.quantity, 0);
}
