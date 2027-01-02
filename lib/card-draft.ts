import {
  FONT_KEYS,
  ALL_LAYOUTS,
  LOGO_MAX_CHARS,
  TEXT_LIMITS,
  TEXT_SCALE_MAX,
  TEXT_SCALE_MIN,
  CARD_TIERS,
  coerceToTier,
  normalizeHex,
  type CardDesign,
  type CardTier,
} from "@/lib/card-design";

// A design made before signing in is kept in this browser only, so it survives sign-in
const KEY = "vibelink-card-draft-v1";

function pick<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === "string" && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : fallback;
}

function text(value: unknown, max: number): string {
  return typeof value === "string" ? value.slice(0, max) : "";
}

function num(value: unknown, fallback: number, min: number, max: number): number {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : fallback;
}

export function saveCardDraft(design: CardDesign): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(design));
  } catch {
    // Storage can be full or blocked. The designer still works without it.
  }
}

export function clearCardDraft(): void {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    // Nothing to clear
  }
}

export function loadCardDraft(): CardDesign | null {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return null;
    const row = JSON.parse(raw) as Record<string, unknown>;
    if (!row || typeof row !== "object") return null;

    const logo =
      typeof row.logoData === "string" &&
      row.logoData.startsWith("data:image/png;base64,") &&
      row.logoData.length <= LOGO_MAX_CHARS
        ? row.logoData
        : null;

    const backLogoShow = row.backLogoShow === true && logo !== null;
    // A logo always shows on at least one side
    const frontLogoShow = row.frontLogoShow !== false || !backLogoShow;

    const design: CardDesign = {
      tier: pick(row.tier, CARD_TIERS, "essential"),
      layout: pick(row.layout, ALL_LAYOUTS, "classic"),
      font: pick(row.font, FONT_KEYS, "modern"),
      bgColor: normalizeHex(typeof row.bgColor === "string" ? row.bgColor : null) ?? "#FBF8F0",
      accent: normalizeHex(typeof row.accent === "string" ? row.accent : null) ?? "#2A9D8F",
      displayName: text(row.displayName, TEXT_LIMITS.name),
      title: text(row.title, TEXT_LIMITS.title),
      company: text(row.company, TEXT_LIMITS.company),
      showCompany: row.showCompany !== false,
      textScale: num(row.textScale, 1, TEXT_SCALE_MIN, TEXT_SCALE_MAX),
      nameColor: normalizeHex(typeof row.nameColor === "string" ? row.nameColor : null),
      titleColor: normalizeHex(typeof row.titleColor === "string" ? row.titleColor : null),
      companyColor: normalizeHex(typeof row.companyColor === "string" ? row.companyColor : null),
      logoData: logo,
      logoX: num(row.logoX, 0.2, 0, 1),
      logoY: num(row.logoY, 0.22, 0, 1),
      logoScale: num(row.logoScale, 0.16, 0.05, 0.5),
      frontLogoShow,
      backLogoShow,
      backLogoX: num(row.backLogoX, 0.5, 0, 1),
      backLogoY: num(row.backLogoY, 0.4, 0, 1),
      backLogoScale: num(row.backLogoScale, 0.2, 0.05, 0.5),
    };

    return design.tier === "essential" ? coerceToTier(design, "essential") : design;
  } catch {
    return null;
  }
}

export function readTierParam(value: string | null): CardTier | null {
  return value === "essential" || value === "premium" ? value : null;
}