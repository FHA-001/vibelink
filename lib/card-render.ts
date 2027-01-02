import {
  CARD_HEIGHT,
  CARD_WIDTH,
  blendHex,
  cardPalette,
  clampTextScale,
  contrastRatio,
  hexToRgb,
  normalizeHex,
  onColor,
  type CardDesign,
  type CardLayout,
} from "@/lib/card-design";

export type FontSpec = { family: string; nameWeight: number; bodyWeight: number };

// The customer's own logo is decoded in memory, so it is either a picture or a canvas
export type LogoSource = HTMLImageElement | HTMLCanvasElement;

function sourceSize(src: LogoSource): { w: number; h: number } {
  return src instanceof HTMLImageElement
    ? { w: src.naturalWidth, h: src.naturalHeight }
    : { w: src.width, h: src.height };
}

export type CardAssets = {
  // The VibeLink logo, used on the back
  logo: HTMLImageElement | null;
  // The customer's own logo (Premium), used on the front and, if chosen, the back
  userLogo: LogoSource | null;
  // A canvas holding the finished QR code
  qr: HTMLCanvasElement | null;
};

export type RenderOptions = {
  design: CardDesign;
  username: string;
  font: FontSpec;
  // The Compact font, always used for the small "POWERED BY VIBELINK" line
  compactFont: FontSpec;
  assets: CardAssets;
};

const W = CARD_WIDTH;
const H = CARD_HEIGHT;

// The printer cannot print on the thin edges of the card. Everything is drawn
// inside this margin (about 3 mm), so the plain card edge looks like a frame.
const MARGIN = 36;
const PANEL_RADIUS = 30;
// Exported so downloads can crop the PNG to the printable area only
export const CARD_MARGIN = MARGIN;
export const CARD_PANEL_RADIUS = PANEL_RADIUS;
const LEFT = 92; // left edge of the text
const RIGHT = W - 92; // right edge of the content

const GOLD = "#C9A227";
const TEAL = "#2A9D8F";

// The small line on the back. Change the size here if you want it bigger or smaller.
const TAGLINE_SIZE = 22;

// ---------- Layout plans ----------

type Decor =
  | "swoosh"
  | "none"
  | "band"
  | "split"
  | "stripe"
  | "frame"
  | "footer"
  | "bar-center"
  | "bar-left"
  | "bar-top"
  | "circle"
  | "wave"
  | "panel-right"
  | "ribbon"
  | "dots"
  | "pill"
  | "ripple"
  | "fade"
  | "corners"
  | "duo"
  | "executive"
  | "swiss"
  | "slash"
  | "arch"
  | "orbit"
  | "mesh"
  | "luxe"
  | "monogram"
  | "sidebar"
  | "topbanner"
  | "horizon"
  | "facets"
  | "pinstripe"
  | "crest"
  | "duotone"
  | "column"
  | "halftone"
  | "chevron"
  | "laurel"
  | "keyline"
  | "sweepwave"
  | "scallop"
  | "goldcurve"
  | "cornercurve"
  | "elegant"
  | "bottomwaves"
  | "chevronpanel"
  | "curveduo"
  | "hexagon";

type QrPlan = {
  x: number;
  y: number;
  size: number;
  border: "accent" | "panel" | "line";
};

type FrontPlan = {
  decor: Decor;
  align: "left" | "center";
  textX: number;
  maxWidth: number;
  nameY: number;
  nameMax: number;
  nameLines: 1 | 2;
  titleY: number;
  companyY: number;
  // What sits behind each line, so the Auto colour and the designer's
  // readability warning match the drawing: on the solid accent, or on a
  // tint of it (the alpha of accent over the card colour at that line).
  nameOnAccent?: boolean;
  subOnAccent?: boolean;
  titleOnAccent?: boolean;
  companyOnAccent?: boolean;
  nameBlend?: number;
  titleBlend?: number;
  companyBlend?: number;
  tapOnAccent?: boolean;
  tapBlend?: number;
  qr: QrPlan;
};

const PLANS: Record<CardLayout, FrontPlan> = {
  classic: {
    decor: "swoosh",
    align: "left",
    textX: LEFT,
    maxWidth: 518,
    nameY: 336,
    nameMax: 72,
    nameLines: 1,
    titleY: 392,
    companyY: 436,
    qr: { x: RIGHT - 270, y: 204, size: 270, border: "accent" },
  },
  centered: {
    decor: "bar-center",
    align: "center",
    textX: W / 2,
    maxWidth: 800,
    nameY: 186,
    nameMax: 64,
    nameLines: 1,
    titleY: 238,
    companyY: 278,
    qr: { x: (W - 236) / 2, y: 320, size: 236, border: "accent" },
  },
  bold: {
    decor: "band",
    align: "left",
    textX: LEFT,
    maxWidth: 548,
    nameY: 190,
    nameMax: 68,
    nameLines: 1,
    titleY: 300,
    companyY: 344,
    nameOnAccent: true,
    tapOnAccent: true,
    qr: { x: RIGHT - 240, y: 176, size: 240, border: "panel" },
  },
  split: {
    decor: "split",
    align: "left",
    textX: LEFT,
    maxWidth: 350,
    nameY: 262,
    nameMax: 56,
    nameLines: 2,
    titleY: 396,
    companyY: 440,
    nameOnAccent: true,
    subOnAccent: true,
    qr: { x: 598, y: 206, size: 250, border: "accent" },
  },
  minimal: {
    decor: "bar-left",
    align: "left",
    textX: LEFT + 30,
    maxWidth: 530,
    nameY: 322,
    nameMax: 70,
    nameLines: 1,
    titleY: 378,
    companyY: 422,
    qr: { x: RIGHT - 220, y: 222, size: 220, border: "line" },
  },
  stripe: {
    decor: "stripe",
    align: "left",
    textX: LEFT,
    maxWidth: 540,
    nameY: 262,
    nameMax: 70,
    nameLines: 1,
    titleY: 318,
    companyY: 362,
    qr: { x: RIGHT - 250, y: 190, size: 250, border: "accent" },
  },
  frame: {
    decor: "frame",
    align: "left",
    textX: LEFT,
    maxWidth: 520,
    nameY: 334,
    nameMax: 70,
    nameLines: 1,
    titleY: 390,
    companyY: 434,
    qr: { x: RIGHT - 260, y: 210, size: 260, border: "accent" },
  },
  banner: {
    decor: "footer",
    align: "left",
    textX: LEFT,
    maxWidth: 540,
    nameY: 262,
    nameMax: 70,
    nameLines: 1,
    titleY: 514,
    companyY: 550,
    subOnAccent: true,
    qr: { x: RIGHT - 240, y: 150, size: 240, border: "accent" },
  },
  mirror: {
    decor: "bar-top",
    align: "left",
    textX: LEFT + 326,
    maxWidth: 502,
    nameY: 316,
    nameMax: 66,
    nameLines: 1,
    titleY: 372,
    companyY: 416,
    qr: { x: LEFT, y: 196, size: 270, border: "accent" },
  },
  // A large accent circle behind the QR code
  spotlight: {
    decor: "circle",
    align: "left",
    textX: LEFT,
    maxWidth: 440,
    nameY: 336,
    nameMax: 70,
    nameLines: 1,
    titleY: 392,
    companyY: 436,
    qr: { x: 635, y: 235, size: 230, border: "panel" },
  },
  // A wavy accent band along the bottom
  wave: {
    decor: "wave",
    align: "left",
    textX: LEFT,
    maxWidth: 520,
    nameY: 250,
    nameMax: 70,
    nameLines: 1,
    titleY: 306,
    companyY: 350,
    qr: { x: RIGHT - 240, y: 160, size: 240, border: "accent" },
  },
  // A solid accent panel on the right holds the QR code
  panel: {
    decor: "panel-right",
    align: "left",
    textX: LEFT,
    maxWidth: 340,
    nameY: 262,
    nameMax: 56,
    nameLines: 2,
    titleY: 396,
    companyY: 440,
    tapOnAccent: true,
    qr: { x: 598, y: 206, size: 250, border: "panel" },
  },
  // A diagonal ribbon across the top left corner
  ribbon: {
    decor: "ribbon",
    align: "left",
    textX: LEFT,
    maxWidth: 518,
    nameY: 336,
    nameMax: 72,
    nameLines: 1,
    titleY: 392,
    companyY: 436,
    qr: { x: RIGHT - 270, y: 204, size: 270, border: "accent" },
  },
  // A small grid of dots in the lower left corner
  dots: {
    decor: "dots",
    align: "left",
    textX: LEFT,
    maxWidth: 518,
    nameY: 300,
    nameMax: 72,
    nameLines: 1,
    titleY: 356,
    companyY: 400,
    qr: { x: RIGHT - 250, y: 190, size: 250, border: "accent" },
  },
  // The name sits on a rounded accent badge
  badge: {
    decor: "pill",
    align: "left",
    textX: LEFT,
    maxWidth: 484,
    nameY: 336,
    nameMax: 66,
    nameLines: 1,
    titleY: 392,
    companyY: 436,
    nameOnAccent: true,
    subOnAccent: true,
    qr: { x: RIGHT - 240, y: 200, size: 240, border: "accent" },
  },
  // Rings spreading from the top left corner
  ripple: {
    decor: "ripple",
    align: "left",
    textX: LEFT,
    maxWidth: 518,
    nameY: 346,
    nameMax: 72,
    nameLines: 1,
    titleY: 402,
    companyY: 446,
    qr: { x: RIGHT - 270, y: 204, size: 270, border: "accent" },
  },
  // The accent colour fades in from the bottom
  fade: {
    decor: "fade",
    align: "left",
    textX: LEFT,
    maxWidth: 518,
    nameY: 290,
    nameMax: 72,
    nameLines: 1,
    titleY: 346,
    companyY: 390,
    qr: { x: RIGHT - 250, y: 180, size: 250, border: "accent" },
  },
  // Four accent corner marks
  corners: {
    decor: "corners",
    align: "left",
    textX: LEFT + 10,
    maxWidth: 520,
    nameY: 322,
    nameMax: 70,
    nameLines: 1,
    titleY: 378,
    companyY: 422,
    qr: { x: RIGHT - 230, y: 214, size: 230, border: "line" },
  },
  // A slim accent bar along the top and the bottom
  duo: {
    decor: "duo",
    align: "left",
    textX: LEFT,
    maxWidth: 518,
    nameY: 300,
    nameMax: 72,
    nameLines: 1,
    titleY: 356,
    companyY: 400,
    qr: { x: RIGHT - 250, y: 190, size: 250, border: "accent" },
  },
  // Essential: fine double hairlines 
  executive: {
    decor: "executive",
    align: "left",
    textX: LEFT,
    maxWidth: 500,
    nameY: 330,
    nameMax: 68,
    nameLines: 1,
    titleY: 386,
    companyY: 430,
    qr: { x: 650, y: 204, size: 250, border: "line" },
  },
  // A strict grid: text top left, a small QR code bottom right
  swiss: {
    decor: "swiss",
    align: "left",
    textX: LEFT,
    maxWidth: 620,
    nameY: 196,
    nameMax: 72,
    nameLines: 1,
    titleY: 250,
    companyY: 292,
    qr: { x: 724, y: 356, size: 188, border: "accent" },
  },
  // A diagonal accent slash separates a narrow text column from the QR code
  slash: {
    decor: "slash",
    align: "left",
    textX: LEFT,
    maxWidth: 330,
    nameY: 252,
    nameMax: 58,
    nameLines: 2,
    titleY: 404,
    companyY: 448,
    qr: { x: 680, y: 210, size: 240, border: "accent" },
  },
  // A solid accent arch holds the QR code on the right
  arch: {
    decor: "arch",
    align: "left",
    textX: LEFT,
    maxWidth: 460,
    nameY: 330,
    nameMax: 68,
    nameLines: 1,
    titleY: 386,
    companyY: 430,
    qr: { x: 670, y: 290, size: 200, border: "panel" },
  },
  // Concentric rings spread out from behind the QR code
  orbit: {
    decor: "orbit",
    align: "left",
    textX: LEFT,
    maxWidth: 410,
    nameY: 330,
    nameMax: 66,
    nameLines: 1,
    titleY: 386,
    companyY: 430,
    qr: { x: 640, y: 220, size: 220, border: "accent" },
  },
  // Soft colour washes in the corners, strongest behind the tap line
  mesh: {
    decor: "mesh",
    align: "left",
    textX: LEFT,
    maxWidth: 500,
    nameY: 322,
    nameMax: 70,
    nameLines: 1,
    titleY: 378,
    companyY: 422,
    nameBlend: 0.08,
    titleBlend: 0.12,
    companyBlend: 0.12,
    tapBlend: 0.35,
    qr: { x: 660, y: 200, size: 250, border: "accent" },
  },
  // Centred text inside a double border with diamond corners
  luxe: {
    decor: "luxe",
    align: "center",
    textX: W / 2,
    maxWidth: 740,
    nameY: 238,
    nameMax: 66,
    nameLines: 1,
    titleY: 290,
    companyY: 330,
    qr: { x: 416, y: 356, size: 180, border: "accent" },
  },
  // The owner's initials in a ring, text low on the left
  monogram: {
    decor: "monogram",
    align: "left",
    textX: LEFT,
    maxWidth: 500,
    nameY: 424,
    nameMax: 66,
    nameLines: 1,
    titleY: 478,
    companyY: 520,
    qr: { x: 660, y: 200, size: 250, border: "accent" },
  },
  // A narrow accent sidebar on the right holds the QR code and tap line
  sidebar: {
    decor: "sidebar",
    align: "left",
    textX: LEFT,
    maxWidth: 540,
    nameY: 322,
    nameMax: 70,
    nameLines: 1,
    titleY: 378,
    companyY: 422,
    tapOnAccent: true,
    qr: { x: 738, y: 214, size: 200, border: "panel" },
  },
  // Name and title on a solid accent banner across the top
  topbanner: {
    decor: "topbanner",
    align: "left",
    textX: LEFT,
    maxWidth: 520,
    nameY: 150,
    nameMax: 68,
    nameLines: 1,
    titleY: 200,
    companyY: 292,
    nameOnAccent: true,
    titleOnAccent: true,
    tapOnAccent: true,
    qr: { x: 680, y: 280, size: 240, border: "accent" },
  },
  // Everything sits above a solid accent band along the bottom
  horizon: {
    decor: "horizon",
    align: "left",
    textX: LEFT,
    maxWidth: 540,
    nameY: 204,
    nameMax: 70,
    nameLines: 1,
    titleY: 260,
    companyY: 304,
    qr: { x: 680, y: 150, size: 240, border: "accent" },
  },
  // Geometric accent facets fill the right side behind the QR code
  facets: {
    decor: "facets",
    align: "left",
    textX: LEFT,
    maxWidth: 430,
    nameY: 330,
    nameMax: 66,
    nameLines: 1,
    titleY: 386,
    companyY: 430,
    tapOnAccent: true,
    qr: { x: 690, y: 220, size: 230, border: "panel" },
  },
  // Fine vertical pinstripes over the whole card
  pinstripe: {
    decor: "pinstripe",
    align: "left",
    textX: LEFT,
    maxWidth: 500,
    nameY: 330,
    nameMax: 68,
    nameLines: 1,
    titleY: 386,
    companyY: 430,
    nameBlend: 0.04,
    titleBlend: 0.04,
    companyBlend: 0.04,
    tapBlend: 0.04,
    qr: { x: 660, y: 204, size: 250, border: "accent" },
  },
  // A shield crest top left, text low on the left
  crest: {
    decor: "crest",
    align: "left",
    textX: LEFT,
    maxWidth: 500,
    nameY: 436,
    nameMax: 66,
    nameLines: 1,
    titleY: 488,
    companyY: 528,
    qr: { x: 660, y: 200, size: 250, border: "accent" },
  },
  // Two offset blocks: name on solid accent, QR code on its tint
  duotone: {
    decor: "duotone",
    align: "left",
    textX: LEFT,
    maxWidth: 460,
    nameY: 176,
    nameMax: 66,
    nameLines: 1,
    titleY: 228,
    companyY: 452,
    nameOnAccent: true,
    titleOnAccent: true,
    qr: { x: 690, y: 362, size: 210, border: "accent" },
  },
  // Vertical accent columns on the left, QR code and text to their right
  column: {
    decor: "column",
    align: "left",
    textX: 480,
    maxWidth: 440,
    nameY: 330,
    nameMax: 66,
    nameLines: 1,
    titleY: 386,
    companyY: 430,
    qr: { x: 180, y: 210, size: 240, border: "accent" },
  },
  // A halftone dot gradient grows towards the bottom right corner
  halftone: {
    decor: "halftone",
    align: "left",
    textX: LEFT,
    maxWidth: 500,
    nameY: 322,
    nameMax: 70,
    nameLines: 1,
    titleY: 378,
    companyY: 422,
    nameBlend: 0.03,
    titleBlend: 0.05,
    companyBlend: 0.06,
    tapBlend: 0.05,
    qr: { x: 660, y: 196, size: 250, border: "panel" },
  },
  // Stacked chevron bands along the bottom, text and QR code above
  chevron: {
    decor: "chevron",
    align: "left",
    textX: LEFT,
    maxWidth: 520,
    nameY: 246,
    nameMax: 70,
    nameLines: 1,
    titleY: 302,
    companyY: 346,
    qr: { x: 680, y: 156, size: 240, border: "accent" },
  },
  // Laurel branches curve around the QR code
  laurel: {
    decor: "laurel",
    align: "left",
    textX: LEFT,
    maxWidth: 430,
    nameY: 330,
    nameMax: 66,
    nameLines: 1,
    titleY: 386,
    companyY: 430,
    qr: { x: 665, y: 225, size: 210, border: "accent" },
  },
  // An offset keyline frame with an accent tab on its top edge
  keyline: {
    decor: "keyline",
    align: "left",
    textX: 110,
    maxWidth: 480,
    nameY: 330,
    nameMax: 68,
    nameLines: 1,
    titleY: 386,
    companyY: 430,
    qr: { x: 650, y: 204, size: 240, border: "accent" },
  },
  // A solid top panel swept away by a wave, company and QR below it
  sweepwave: {
    decor: "sweepwave", align: "left", textX: LEFT, maxWidth: 500,
    nameY: 172, nameMax: 68, nameLines: 1, titleY: 224, companyY: 452,
    nameOnAccent: true, titleOnAccent: true, tapOnAccent: true,
    qr: { x: 690, y: 338, size: 210, border: "accent" },
  },
  // A solid side panel with a scalloped edge, QR on the open side
  scallop: {
    decor: "scallop", align: "left", textX: LEFT, maxWidth: 360,
    nameY: 252, nameMax: 58, nameLines: 2, titleY: 404, companyY: 448,
    nameOnAccent: true, subOnAccent: true,
    qr: { x: 668, y: 216, size: 242, border: "accent" },
  },
  // A sweeping curve separates the text from a tinted QR side
  goldcurve: {
    decor: "goldcurve", align: "left", textX: LEFT, maxWidth: 430,
    nameY: 302, nameMax: 66, nameLines: 2, titleY: 446, companyY: 490,
    tapBlend: 0.14,
    qr: { x: 682, y: 228, size: 232, border: "accent" },
  },
  // A curved corner panel wraps the QR side
  cornercurve: {
    decor: "cornercurve", align: "left", textX: LEFT, maxWidth: 470,
    nameY: 302, nameMax: 68, nameLines: 1, titleY: 358, companyY: 402,
    tapBlend: 0.18,
    qr: { x: 688, y: 262, size: 226, border: "accent" },
  },
  // QR left of a fine vertical divider, text to its right
  elegant: {
    decor: "elegant", align: "left", textX: 508, maxWidth: 412,
    nameY: 262, nameMax: 62, nameLines: 1, titleY: 318, companyY: 362,
    qr: { x: 116, y: 204, size: 242, border: "line" },
  },
  // Layered waves roll along the bottom under text and QR
  bottomwaves: {
    decor: "bottomwaves", align: "left", textX: LEFT, maxWidth: 520,
    nameY: 222, nameMax: 70, nameLines: 1, titleY: 278, companyY: 322,
    qr: { x: 688, y: 150, size: 232, border: "accent" },
  },
  // An angled chevron panel holds the text, QR on the open side
  chevronpanel: {
    decor: "chevronpanel", align: "left", textX: LEFT, maxWidth: 350,
    nameY: 252, nameMax: 58, nameLines: 2, titleY: 404, companyY: 448,
    nameOnAccent: true, subOnAccent: true,
    qr: { x: 676, y: 216, size: 242, border: "accent" },
  },
  // A curve splits QR and text, the text on solid accent
  curveduo: {
    decor: "curveduo", align: "left", textX: 552, maxWidth: 368,
    nameY: 252, nameMax: 58, nameLines: 2, titleY: 404, companyY: 448,
    nameOnAccent: true, subOnAccent: true, tapOnAccent: true,
    qr: { x: 104, y: 206, size: 252, border: "accent" },
  },
  // The QR sits in a hexagon frame on an accent side panel
  hexagon: {
    decor: "hexagon", align: "left", textX: LEFT, maxWidth: 460,
    nameY: 322, nameMax: 68, nameLines: 1, titleY: 378, companyY: 422,
    tapOnAccent: true,
    qr: { x: 688, y: 228, size: 208, border: "panel" },
  },
};

// The back keeps a simpler version of the same decoration
const BACK_DECOR: Record<CardLayout, Decor> = {
  classic: "swoosh",
  centered: "swoosh",
  bold: "band",
  split: "swoosh",
  minimal: "none",
  stripe: "stripe",
  frame: "frame",
  banner: "band",
  mirror: "swoosh",
  spotlight: "swoosh",
  wave: "band",
  panel: "stripe",
  ribbon: "ribbon",
  dots: "dots",
  badge: "none",
  ripple: "ripple",
  fade: "fade",
  corners: "corners",
  duo: "duo",
  executive: "executive",
  swiss: "swiss",
  slash: "slash",
  arch: "arch",
  orbit: "orbit",
  mesh: "mesh",
  luxe: "luxe",
  monogram: "monogram",
  sidebar: "sidebar",
  topbanner: "topbanner",
  horizon: "horizon",
  facets: "facets",
  pinstripe: "pinstripe",
  crest: "crest",
  duotone: "duotone",
  column: "column",
  halftone: "halftone",
  chevron: "chevron",
  laurel: "laurel",
  keyline: "keyline",
  sweepwave: "sweepwave",
  scallop: "scallop",
  goldcurve: "goldcurve",
  cornercurve: "cornercurve",
  elegant: "elegant",
  bottomwaves: "bottomwaves",
  chevronpanel: "chevronpanel",
  curveduo: "curveduo",
  hexagon: "hexagon",
};

// "POWERED BY VIBELINK" sits at the bottom of the front, placed so it never meets the decoration
const POWERED: Record<
  CardLayout,
  {
    x: number;
    y: number;
    align: "left" | "center" | "right";
    onAccent?: boolean;
    // Alpha of accent tinted over the card colour where the line sits
    blend?: number;
  }
> = {
  classic: { x: W / 2, y: 586, align: "center" },
  centered: { x: W / 2, y: 588, align: "center" },
  bold: { x: W / 2, y: 586, align: "center" },
  split: { x: LEFT, y: 582, align: "left", onAccent: true },
  minimal: { x: W / 2, y: 586, align: "center" },
  stripe: { x: RIGHT, y: 582, align: "right" },
  frame: { x: W / 2, y: 556, align: "center" },
  banner: { x: W / 2, y: 588, align: "center", onAccent: true },
  mirror: { x: W / 2, y: 586, align: "center" },
  spotlight: { x: W / 2, y: 586, align: "center" },
  wave: { x: W / 2, y: 586, align: "center", onAccent: true },
  panel: { x: LEFT, y: 586, align: "left" },
  ribbon: { x: W / 2, y: 586, align: "center" },
  dots: { x: W / 2, y: 586, align: "center" },
  badge: { x: W / 2, y: 586, align: "center" },
  ripple: { x: W / 2, y: 586, align: "center" },
  fade: { x: W / 2, y: 586, align: "center" },
  corners: { x: W / 2, y: 586, align: "center" },
  duo: { x: W / 2, y: 566, align: "center" },
  executive: { x: W / 2, y: 556, align: "center" },
  swiss: { x: LEFT, y: 586, align: "left" },
  slash: { x: LEFT, y: 586, align: "left" },
  arch: { x: LEFT, y: 586, align: "left" },
  orbit: { x: W / 2, y: 586, align: "center" },
  mesh: { x: W / 2, y: 586, align: "center", blend: 0.15 },
  luxe: { x: W / 2, y: 566, align: "center" },
  monogram: { x: LEFT, y: 586, align: "left" },
  sidebar: { x: LEFT, y: 586, align: "left" },
  topbanner: { x: W / 2, y: 586, align: "center" },
  horizon: { x: W / 2, y: 556, align: "center", onAccent: true },
  facets: { x: LEFT, y: 586, align: "left" },
  pinstripe: { x: W / 2, y: 586, align: "center", blend: 0.04 },
  crest: { x: W / 2, y: 586, align: "center" },
  duotone: { x: LEFT, y: 586, align: "left" },
  column: { x: 920, y: 586, align: "right" },
  halftone: { x: W / 2, y: 586, align: "center", blend: 0.12 },
  chevron: { x: W / 2, y: 580, align: "center", onAccent: true },
  laurel: { x: W / 2, y: 586, align: "center" },
  keyline: { x: W / 2, y: 586, align: "center" },
  sweepwave: { x: LEFT, y: 586, align: "left" },
  scallop: { x: LEFT, y: 586, align: "left", onAccent: true },
  goldcurve: { x: LEFT, y: 586, align: "left" },
  cornercurve: { x: LEFT, y: 586, align: "left" },
  elegant: { x: W / 2, y: 586, align: "center" },
  bottomwaves: { x: W / 2, y: 586, align: "center", onAccent: true },
  chevronpanel: { x: LEFT, y: 586, align: "left", onAccent: true },
  curveduo: { x: 920, y: 586, align: "right", onAccent: true },
  hexagon: { x: LEFT, y: 586, align: "left" },
};

// ---------- Drawing helpers ----------

function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawContain(
  ctx: CanvasRenderingContext2D,
  img: LogoSource,
  x: number,
  y: number,
  w: number,
  h: number
) {
  const size = sourceSize(img);
  const iw = size.w || w;
  const ih = size.h || h;
  const scale = Math.min(w / iw, h / ih);
  const dw = iw * scale;
  const dh = ih * scale;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function withAlpha(hex: string, alpha: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

// Where the customer's logo sits on the front or the back of the card,
// always kept inside the printable area. A side where the logo is switched off returns nothing.
export function userLogoRect(
  design: CardDesign,
  img: LogoSource | null,
  side: "front" | "back" = "front"
): { x: number; y: number; w: number; h: number } | null {
  if (!design.logoData || !img) return null;
  if (side === "front" && !design.frontLogoShow) return null;
  if (side === "back" && !design.backLogoShow) return null;

  const scale = side === "front" ? design.logoScale : design.backLogoScale;
  const cx = side === "front" ? design.logoX : design.backLogoX;
  const cy = side === "front" ? design.logoY : design.backLogoY;

  const w = clamp(scale, 0.05, 0.5) * W;
  const size = sourceSize(img);
  const ratio = (size.h || 1) / (size.w || 1);
  const h = w * ratio;
  const x = clamp(cx * W - w / 2, MARGIN + 8, W - MARGIN - 8 - w);
  const y = clamp(cy * H - h / 2, MARGIN + 8, H - MARGIN - 8 - h);
  return { x, y, w, h };
}

function measure(
  ctx: CanvasRenderingContext2D,
  text: string,
  weight: number,
  size: number,
  family: string
): number {
  ctx.font = `${weight} ${size}px ${family}`;
  return ctx.measureText(text).width;
}

type LineOptions = {
  x: number;
  y: number;
  align: CanvasTextAlign;
  weight: number;
  family: string;
  maxSize: number;
  minSize: number;
  maxWidth: number;
  color: string;
};

// Draws one line of text, shrinking it to fit, and adding "..." only as a last resort
function drawLine(ctx: CanvasRenderingContext2D, text: string, o: LineOptions) {
  let size = o.maxSize;
  ctx.font = `${o.weight} ${size}px ${o.family}`;
  while (size > o.minSize && ctx.measureText(text).width > o.maxWidth) {
    size -= 2;
    ctx.font = `${o.weight} ${size}px ${o.family}`;
  }

  let out = text;
  if (ctx.measureText(out).width > o.maxWidth) {
    while (out.length > 1 && ctx.measureText(`${out}…`).width > o.maxWidth) {
      out = out.slice(0, -1);
    }
    out = `${out.trimEnd()}…`;
  }

  ctx.fillStyle = o.color;
  ctx.textAlign = o.align;
  ctx.textBaseline = "alphabetic";
  ctx.fillText(out, o.x, o.y);
}

// The name, on one line, or on two lines for layouts with a narrow text column
function drawName(
  ctx: CanvasRenderingContext2D,
  text: string,
  plan: FrontPlan,
  font: FontSpec,
  color: string
) {
  const words = text.trim().split(/\s+/);

  if (plan.nameLines === 2 && words.length > 1) {
    // Split the words where the two lines come out closest in length
    let bestIndex = 1;
    let bestWidth = Infinity;
    for (let i = 1; i < words.length; i++) {
      const a = words.slice(0, i).join(" ");
      const b = words.slice(i).join(" ");
      const widest = Math.max(
        measure(ctx, a, font.nameWeight, plan.nameMax, font.family),
        measure(ctx, b, font.nameWeight, plan.nameMax, font.family)
      );
      if (widest < bestWidth) {
        bestWidth = widest;
        bestIndex = i;
      }
    }
    const first = words.slice(0, bestIndex).join(" ");
    const second = words.slice(bestIndex).join(" ");

    let size = plan.nameMax;
    while (
      size > 30 &&
      Math.max(
        measure(ctx, first, font.nameWeight, size, font.family),
        measure(ctx, second, font.nameWeight, size, font.family)
      ) > plan.maxWidth
    ) {
      size -= 2;
    }

    const common = {
      x: plan.textX,
      align: plan.align as CanvasTextAlign,
      weight: font.nameWeight,
      family: font.family,
      maxSize: size,
      minSize: 30,
      maxWidth: plan.maxWidth,
      color,
    };
    drawLine(ctx, first, { ...common, y: plan.nameY });
    drawLine(ctx, second, { ...common, y: plan.nameY + Math.round(size * 1.12) });
    return;
  }

  drawLine(ctx, text, {
    x: plan.textX,
    y: plan.nameY,
    align: plan.align,
    weight: font.nameWeight,
    family: font.family,
    maxSize: plan.nameMax,
    minSize: 32,
    maxWidth: plan.maxWidth,
    color,
  });
}

function clipToPanel(ctx: CanvasRenderingContext2D, draw: () => void) {
  ctx.save();
  roundedRect(ctx, MARGIN, MARGIN, W - MARGIN * 2, H - MARGIN * 2, PANEL_RADIUS);
  ctx.clip();
  draw();
  ctx.restore();
}

function paintBase(ctx: CanvasRenderingContext2D, bg: string) {
  const palette = cardPalette(bg);

  // The blank card is white, so the unprinted edge stays white
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, W, H);

  roundedRect(ctx, MARGIN, MARGIN, W - MARGIN * 2, H - MARGIN * 2, PANEL_RADIUS);
  ctx.fillStyle = bg;
  ctx.fill();

  if (palette.lightBg) {
    ctx.strokeStyle = "rgba(24, 45, 58, 0.14)";
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}

function polygon(
  ctx: CanvasRenderingContext2D,
  points: [number, number][],
  fill: string
) {
  ctx.beginPath();
  points.forEach(([x, y], index) => {
    if (index === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

// An arch: a rectangle with a semicircular top, centred on cx
function archPath(
  ctx: CanvasRenderingContext2D,
  cx: number,
  top: number,
  halfWidth: number,
  bottomY: number
) {
  ctx.beginPath();
  ctx.moveTo(cx - halfWidth, bottomY);
  ctx.lineTo(cx - halfWidth, top + halfWidth);
  ctx.arc(cx, top + halfWidth, halfWidth, Math.PI, 0);
  ctx.lineTo(cx + halfWidth, bottomY);
  ctx.closePath();
}

// A shield outline centred on cx, from topY to a point at bottomY
function shieldPath(
  ctx: CanvasRenderingContext2D,
  cx: number,
  topY: number,
  halfWidth: number,
  bottomY: number
) {
  const shoulder = topY + (bottomY - topY) * 0.45;
  ctx.beginPath();
  ctx.moveTo(cx - halfWidth, topY);
  ctx.lineTo(cx + halfWidth, topY);
  ctx.lineTo(cx + halfWidth, shoulder);
  ctx.quadraticCurveTo(cx + halfWidth, bottomY - 34, cx, bottomY);
  ctx.quadraticCurveTo(cx - halfWidth, bottomY - 34, cx - halfWidth, shoulder);
  ctx.closePath();
}

function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "YN";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

type DecorOptions = {
  bg: string;
  displayName: string;
  font: FontSpec;
  side: "front" | "back";
};

function drawDecor(
  ctx: CanvasRenderingContext2D,
  decor: Decor,
  accent: string,
  o: DecorOptions
) {
  const right = W - MARGIN;
  const bottom = H - MARGIN;
  const line = accent.toUpperCase() === GOLD ? TEAL : GOLD;
  const back = o.side === "back";
  // A tint of the accent over the card colour, for shaded parts of a layout
  const tint = (alpha: number) => blendHex(accent, o.bg, alpha);

  switch (decor) {
    case "swoosh":
      clipToPanel(ctx, () => {
        ctx.fillStyle = accent;
        ctx.beginPath();
        ctx.moveTo(MARGIN, MARGIN);
        ctx.lineTo(MARGIN + 200, MARGIN);
        ctx.quadraticCurveTo(MARGIN + 70, MARGIN + 55, MARGIN, MARGIN + 180);
        ctx.closePath();
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(right, bottom);
        ctx.lineTo(right - 190, bottom);
        ctx.quadraticCurveTo(right - 60, bottom - 50, right, bottom - 170);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = line;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(MARGIN, MARGIN + 250);
        ctx.quadraticCurveTo(MARGIN + 140, MARGIN + 70, MARGIN + 330, MARGIN);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(right, bottom - 250);
        ctx.quadraticCurveTo(right - 140, bottom - 70, right - 330, bottom);
        ctx.stroke();
      });
      break;

    case "band":
      clipToPanel(ctx, () => {
        ctx.fillStyle = accent;
        ctx.fillRect(MARGIN, MARGIN, W - MARGIN * 2, 200);
      });
      break;

    case "split":
      clipToPanel(ctx, () => {
        ctx.fillStyle = accent;
        ctx.fillRect(MARGIN, MARGIN, 434, H - MARGIN * 2);
      });
      break;

    case "stripe":
      clipToPanel(ctx, () => {
        ctx.fillStyle = accent;
        ctx.beginPath();
        ctx.moveTo(MARGIN, bottom);
        ctx.lineTo(MARGIN, bottom - 190);
        ctx.lineTo(MARGIN + 384, bottom);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = line;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(MARGIN, bottom - 226);
        ctx.lineTo(MARGIN + 462, bottom);
        ctx.stroke();
      });
      break;

    case "frame":
      roundedRect(ctx, 62, 62, W - 124, H - 124, 20);
      ctx.strokeStyle = accent;
      ctx.lineWidth = 3;
      ctx.stroke();
      break;

    case "footer":
      clipToPanel(ctx, () => {
        ctx.fillStyle = accent;
        ctx.fillRect(MARGIN, 470, W - MARGIN * 2, H - MARGIN - 470);
      });
      break;

    case "bar-center":
      break;

    case "bar-left":
      break;

    case "bar-top":
      break;

    case "circle":
      clipToPanel(ctx, () => {
        ctx.fillStyle = accent;
        ctx.beginPath();
        ctx.arc(750, 350, 200, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = line;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(750, 350, 218, 0, Math.PI * 2);
        ctx.stroke();
      });
      break;

    case "wave":
      clipToPanel(ctx, () => {
        ctx.fillStyle = accent;
        ctx.beginPath();
        ctx.moveTo(MARGIN, 500);
        ctx.bezierCurveTo(200, 430, 360, 430, 506, 490);
        ctx.bezierCurveTo(650, 550, 800, 540, right, 470);
        ctx.lineTo(right, bottom);
        ctx.lineTo(MARGIN, bottom);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = line;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(MARGIN, 470);
        ctx.bezierCurveTo(200, 400, 360, 400, 506, 460);
        ctx.bezierCurveTo(650, 520, 800, 510, right, 440);
        ctx.stroke();
      });
      break;

    case "panel-right":
      clipToPanel(ctx, () => {
        ctx.fillStyle = accent;
        ctx.fillRect(470, MARGIN, right - 470, H - MARGIN * 2);
      });
      break;

    case "ribbon":
      clipToPanel(ctx, () => {
        ctx.fillStyle = accent;
        ctx.beginPath();
        ctx.moveTo(MARGIN, 170);
        ctx.lineTo(MARGIN, 262);
        ctx.lineTo(262, MARGIN);
        ctx.lineTo(170, MARGIN);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = line;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(MARGIN, 300);
        ctx.lineTo(300, MARGIN);
        ctx.stroke();
      });
      break;

    case "dots":
      clipToPanel(ctx, () => {
        ctx.fillStyle = accent;
        for (let row = 0; row < 4; row++) {
          for (let col = 0; col < 7; col++) {
            ctx.beginPath();
            ctx.arc(72 + col * 24, 486 + row * 24, 4.5, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      });
      break;

    case "pill":
      roundedRect(ctx, 60, 244, 548, 214, 32);
      ctx.fillStyle = accent;
      ctx.fill();
      break;

    case "ripple":
      clipToPanel(ctx, () => {
        ctx.fillStyle = accent;
        ctx.beginPath();
        ctx.moveTo(MARGIN, MARGIN);
        ctx.arc(MARGIN, MARGIN, 64, 0, Math.PI / 2);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = accent;
        ctx.lineWidth = 3;
        for (const radius of [114, 164, 214]) {
          ctx.beginPath();
          ctx.arc(MARGIN, MARGIN, radius, 0, Math.PI / 2);
          ctx.stroke();
        }
      });
      break;

    case "fade":
      clipToPanel(ctx, () => {
        const gradient = ctx.createLinearGradient(0, bottom, 0, 300);
        gradient.addColorStop(0, withAlpha(accent, 0.4));
        gradient.addColorStop(1, withAlpha(accent, 0));
        ctx.fillStyle = gradient;
        ctx.fillRect(MARGIN, 300, W - MARGIN * 2, bottom - 300);
      });
      break;

    case "corners": {
      const inset = 60;
      const len = 58;
      ctx.strokeStyle = accent;
      ctx.lineWidth = 4;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      const corner = (x: number, y: number, dx: number, dy: number) => {
        ctx.beginPath();
        ctx.moveTo(x + dx * len, y);
        ctx.lineTo(x, y);
        ctx.lineTo(x, y + dy * len);
        ctx.stroke();
      };
      corner(inset, inset, 1, 1);
      corner(W - inset, inset, -1, 1);
      corner(inset, H - inset, 1, -1);
      corner(W - inset, H - inset, -1, -1);
      break;
    }

    case "duo":
      clipToPanel(ctx, () => {
        ctx.fillStyle = accent;
        ctx.fillRect(MARGIN, MARGIN, W - MARGIN * 2, 16);
        ctx.fillRect(MARGIN, bottom - 16, W - MARGIN * 2, 16);
      });
      break;

    case "executive":
      // Fine double hairlines, like foil edging, 
      roundedRect(ctx, 58, 58, W - 116, H - 116, 18);
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2.5;
      ctx.stroke();
      roundedRect(ctx, 67, 67, W - 134, H - 134, 14);
      ctx.strokeStyle = line;
      ctx.lineWidth = 1.25;
      ctx.stroke();
      break;

    case "swiss": {
      // A strict grid of faint lines, one accent square
      ctx.strokeStyle = cardPalette(o.bg).border;
      ctx.lineWidth = 2;
      for (const x of [LEFT, W / 2, 920]) {
        ctx.beginPath();
        ctx.moveTo(x, 64);
        ctx.lineTo(x, bottom - 28);
        ctx.stroke();
      }
      for (const y of [150, 330]) {
        ctx.beginPath();
        ctx.moveTo(64, y);
        ctx.lineTo(right - 28, y);
        ctx.stroke();
      }
      ctx.fillStyle = accent;
      ctx.fillRect(LEFT, 80, 20, 20);
      break;
    }

    case "slash":
      clipToPanel(ctx, () => {
        if (back) {
          // A slimmer slash down the left edge, clear of the centred text
          polygon(ctx, [[MARGIN, MARGIN], [170, MARGIN], [MARGIN, bottom]], accent);
          polygon(
            ctx,
            [[196, MARGIN], [208, MARGIN], [MARGIN + 26, bottom], [MARGIN + 14, bottom]],
            line
          );
        } else {
          polygon(
            ctx,
            [[560, MARGIN], [648, MARGIN], [488, bottom], [400, bottom]],
            accent
          );
          polygon(
            ctx,
            [[536, MARGIN], [548, MARGIN], [388, bottom], [376, bottom]],
            line
          );
        }
      });
      break;

    case "arch":
      clipToPanel(ctx, () => {
        if (back) {
          // The arch as an outline only, centred behind the brand line
          archPath(ctx, W / 2, 140, 192, bottom);
          ctx.strokeStyle = accent;
          ctx.lineWidth = 4;
          ctx.stroke();
          archPath(ctx, W / 2, 160, 174, bottom);
          ctx.strokeStyle = line;
          ctx.lineWidth = 2;
          ctx.stroke();
        } else {
          archPath(ctx, 770, 150, 150, bottom);
          ctx.fillStyle = accent;
          ctx.fill();
          archPath(ctx, 770, 128, 172, bottom);
          ctx.strokeStyle = line;
          ctx.lineWidth = 3;
          ctx.stroke();
        }
      });
      break;

    case "orbit": {
      const cx = back ? W / 2 : 750;
      const cy = back ? 270 : 330;
      const radii = back ? [118, 148, 178] : [168, 204, 240];
      clipToPanel(ctx, () => {
        radii.forEach((radius, index) => {
          ctx.beginPath();
          ctx.arc(cx, cy, radius, 0, Math.PI * 2);
          ctx.strokeStyle = index === 1 ? line : accent;
          ctx.lineWidth = index === 0 ? 4 : 2.5;
          ctx.stroke();
        });
        // One filled dot travelling on the middle ring
        const angle = -0.7;
        ctx.beginPath();
        ctx.arc(
          cx + Math.cos(angle) * radii[1],
          cy + Math.sin(angle) * radii[1],
          10,
          0,
          Math.PI * 2
        );
        ctx.fillStyle = accent;
        ctx.fill();
      });
      break;
    }

    case "mesh":
      // Soft radial washes: accent top right, secondary colour bottom left
      clipToPanel(ctx, () => {
        const blob = (x: number, y: number, r: number, color: string, alpha: number) => {
          const gradient = ctx.createRadialGradient(x, y, 0, x, y, r);
          gradient.addColorStop(0, withAlpha(color, alpha));
          gradient.addColorStop(1, withAlpha(color, 0));
          ctx.fillStyle = gradient;
          ctx.fillRect(MARGIN, MARGIN, W - MARGIN * 2, H - MARGIN * 2);
        };
        blob(right - 40, MARGIN + 30, 460, accent, 0.55);
        blob(MARGIN + 60, bottom - 20, 430, line, 0.38);
        blob(W / 2 - 120, MARGIN + 10, 340, accent, 0.22);
      });
      break;

    case "luxe": {
      // A double border with a small diamond on each inner corner
      roundedRect(ctx, 52, 52, W - 104, H - 104, 16);
      ctx.strokeStyle = accent;
      ctx.lineWidth = 3.5;
      ctx.stroke();
      roundedRect(ctx, 65, 65, W - 130, H - 130, 12);
      ctx.strokeStyle = line;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      for (const [x, y] of [
        [65, 65],
        [W - 65, 65],
        [65, H - 65],
        [W - 65, H - 65],
      ]) {
        polygon(ctx, [[x, y - 11], [x + 11, y], [x, y + 11], [x - 11, y]], accent);
      }
      break;
    }

    case "monogram": {
      const cx = back ? W / 2 : 176;
      const cy = back ? 252 : 196;
      const radius = back ? 96 : 84;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.strokeStyle = accent;
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, radius - 14, 0, Math.PI * 2);
      ctx.strokeStyle = line;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      const initials = initialsOf(o.displayName);
      const palette = cardPalette(o.bg);
      ctx.fillStyle =
        contrastRatio(accent, o.bg) >= 3 ? accent : palette.text;
      ctx.textAlign = "center";
      ctx.textBaseline = "alphabetic";
      ctx.font = `${o.font.nameWeight} ${back ? 72 : 62}px ${o.font.family}`;
      ctx.fillText(initials, cx, cy + (back ? 26 : 22));
      break;
    }

    case "sidebar":
      clipToPanel(ctx, () => {
        // On the back the sidebar narrows so the centred text stays clear
        const x = back ? 824 : 700;
        ctx.fillStyle = accent;
        ctx.fillRect(x, MARGIN, right - x, H - MARGIN * 2);
        ctx.fillStyle = line;
        ctx.fillRect(x - 10, MARGIN, 4, H - MARGIN * 2);
      });
      break;

    case "topbanner":
      clipToPanel(ctx, () => {
        ctx.fillStyle = accent;
        ctx.fillRect(MARGIN, MARGIN, W - MARGIN * 2, 200);
        ctx.fillStyle = line;
        ctx.fillRect(MARGIN, MARGIN + 200, W - MARGIN * 2, 6);
      });
        break;

    case "horizon":
      clipToPanel(ctx, () => {
        if (back) {
          // Only a strip of the band on the back, under the tagline
          ctx.fillStyle = accent;
          ctx.fillRect(MARGIN, bottom - 30, W - MARGIN * 2, 30);
          ctx.fillStyle = line;
          ctx.fillRect(MARGIN, bottom - 38, W - MARGIN * 2, 4);
        } else {
          ctx.fillStyle = accent;
          ctx.fillRect(MARGIN, 430, W - MARGIN * 2, bottom - 430);
          ctx.fillStyle = line;
          ctx.fillRect(MARGIN, 418, W - MARGIN * 2, 5);
        }
      });
      break;

    case "facets":
      clipToPanel(ctx, () => {
        if (back) {
          // A smaller facet cluster in the top right corner only
          polygon(ctx, [[640, MARGIN], [right, MARGIN], [right, 260]], accent);
          polygon(ctx, [[640, MARGIN], [right, 260], [760, 340]], tint(0.5));
        } else {
          // Four triangles fanning from one interior point; the solid one
          // at the top fully covers the tap line
          const px = 800;
          const py = 330;
          polygon(ctx, [[480, MARGIN], [right, MARGIN], [px, py]], accent);
          polygon(ctx, [[right, MARGIN], [right, bottom], [px, py]], tint(0.3));
          polygon(ctx, [[right, bottom], [660, bottom], [px, py]], tint(0.55));
          polygon(ctx, [[660, bottom], [480, MARGIN], [px, py]], tint(0.75));
          polygon(
            ctx,
            [[480, MARGIN], [496, MARGIN], [676, bottom], [660, bottom]],
            line
          );
        }
      });
      break;

    case "pinstripe":
      clipToPanel(ctx, () => {
        ctx.strokeStyle = tint(0.35);
        ctx.lineWidth = 2;
        for (let x = MARGIN + 18; x < right; x += 26) {
          ctx.beginPath();
          ctx.moveTo(x, MARGIN);
          ctx.lineTo(x, bottom);
          ctx.stroke();
        }
        // One stronger pair of stripes down the left
        ctx.fillStyle = accent;
        ctx.fillRect(64, MARGIN, 5, H - MARGIN * 2);
        ctx.fillStyle = line;
        ctx.fillRect(76, MARGIN, 2.5, H - MARGIN * 2);
      });
      break;

    case "crest": {
      const cx = back ? W / 2 : 180;
      const topY = back ? 130 : 100;
      const halfWidth = back ? 86 : 76;
      const bottomY = back ? 336 : 292;
      shieldPath(ctx, cx, topY, halfWidth, bottomY);
      ctx.fillStyle = accent;
      ctx.fill();
      shieldPath(ctx, cx, topY + 14, halfWidth - 14, bottomY - 18);
      ctx.strokeStyle = line;
      ctx.lineWidth = 2.5;
      ctx.stroke();
      // A diamond at the heart of the shield
      const cy = topY + (bottomY - topY) * 0.42;
      polygon(
        ctx,
        [[cx, cy - 34], [cx + 26, cy], [cx, cy + 34], [cx - 26, cy]],
        onColor(accent)
      );
      break;
    }

    case "duotone":
      clipToPanel(ctx, () => {
        if (back) {
          // The two blocks move to the top so the brand line stays clear
          ctx.fillStyle = accent;
          ctx.fillRect(MARGIN, MARGIN, 564, 204);
          ctx.fillStyle = tint(0.25);
          ctx.fillRect(600, 240, right - 600, 130);
        } else {
          ctx.fillStyle = accent;
          ctx.fillRect(MARGIN, MARGIN, 564, 294);
          ctx.fillStyle = tint(0.25);
          ctx.fillRect(600, 330, right - 600, bottom - 330);
        }
      });
        break;

    case "column":
      clipToPanel(ctx, () => {
        // Three vertical columns of different heights and shades
        const columns: [number, number, string][] = [
          [48, 470, accent],
          [82, 566, tint(0.55)],
          [116, 380, tint(0.3)],
        ];
        for (const [x, height, fill] of columns) {
          ctx.fillStyle = fill;
          ctx.fillRect(x, MARGIN, 24, height - MARGIN);
        }
      });
      break;

    case "halftone":
      clipToPanel(ctx, () => {
        // Dots grow towards one corner: bottom right on the front,
        // top right on the back so the brand line stays readable
        const step = 34;
        for (let y = MARGIN + 22; y < bottom; y += step) {
          for (let x = MARGIN + 22; x < right; x += step) {
            const across = (x - MARGIN) / (W - MARGIN * 2);
            const down = back
              ? 1 - (y - MARGIN) / (H - MARGIN * 2)
              : (y - MARGIN) / (H - MARGIN * 2);
            const strength = Math.max(0, (across + down - 0.55) / 1.45);
            const radius = strength * 11;
            if (radius < 0.8) continue;
            ctx.beginPath();
            ctx.arc(x, y, radius, 0, Math.PI * 2);
            ctx.fillStyle = withAlpha(accent, 0.28 + strength * 0.72);
            ctx.fill();
          }
        }
      });
      break;

    case "chevron":
      clipToPanel(ctx, () => {
        // Stacked chevron bands: along the bottom on the front, flipped
        // to the top on the back so the brand line stays clear
        const band = (peakY: number, edgeY: number, fill: string) => {
          if (back) {
            polygon(
              ctx,
              [[MARGIN, edgeY], [W / 2, peakY], [right, edgeY], [right, MARGIN], [MARGIN, MARGIN]],
              fill
            );
          } else {
            polygon(
              ctx,
              [[MARGIN, edgeY], [W / 2, peakY], [right, edgeY], [right, bottom], [MARGIN, bottom]],
              fill
            );
          }
        };
        if (back) {
          band(196, 116, tint(0.3));
          band(162, 82, tint(0.55));
          band(128, 48, accent);
        } else {
          band(392, 472, tint(0.3));
          band(426, 506, tint(0.55));
          band(460, 540, accent);
        }
      });
      break;

    case "laurel": {
      const cx = back ? W / 2 : 770;
      const cy = back ? 262 : 330;
      const radius = back ? 150 : 168;
      clipToPanel(ctx, () => {
        // Two branches of leaves curving up each side, open at the top
        for (const sideSign of [-1, 1]) {
          for (let i = 0; i < 11; i++) {
            const t = i / 10;
            const angle =
              Math.PI / 2 + sideSign * (0.35 + t * (Math.PI - 0.85));
            const x = cx + Math.cos(angle) * radius;
            const y = cy + Math.sin(angle) * radius;
            ctx.save();
            ctx.translate(x, y);
            ctx.rotate(angle + sideSign * 0.65);
            ctx.beginPath();
            ctx.ellipse(0, 0, 30, 11, 0, 0, Math.PI * 2);
            ctx.fillStyle = i % 2 === 0 ? accent : line;
            ctx.fill();
            ctx.restore();
          }
        }
      });
      break;
    }

    case "keyline":
      // An offset frame with an accent tab sitting on its top edge
      roundedRect(ctx, 70, 90, 852, back ? 472 : 442, 10);
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.fillStyle = accent;
      ctx.fillRect(70, 72, 192, 36);
      ctx.fillStyle = line;
      ctx.fillRect(70, 104, 192, 4);
      break;


    case "sweepwave":
      clipToPanel(ctx, () => {
        // Solid top panel, its lower edge swept into a wave, with a
        // tinted wave rolling underneath it
        ctx.fillStyle = tint(0.45);
        ctx.beginPath();
        ctx.moveTo(MARGIN, MARGIN);
        ctx.lineTo(right, MARGIN);
        ctx.lineTo(right, 252);
        ctx.bezierCurveTo(760, 338, 560, 196, 360, 272);
        ctx.bezierCurveTo(220, 324, 120, 300, MARGIN, 330);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = accent;
        ctx.beginPath();
        ctx.moveTo(MARGIN, MARGIN);
        ctx.lineTo(right, MARGIN);
        ctx.lineTo(right, 218);
        ctx.bezierCurveTo(760, 304, 560, 162, 360, 238);
        ctx.bezierCurveTo(220, 290, 120, 266, MARGIN, 296);
        ctx.closePath();
        ctx.fill();
      });
      break;

    case "scallop":
      clipToPanel(ctx, () => {
        // Solid panel whose right edge is a row of scallops; on the
        // back it narrows so the centred brand line stays clear
        const edge = back ? 300 : 520;
        const scallop = (offset: number, fill: string) => {
          ctx.fillStyle = fill;
          ctx.beginPath();
          ctx.moveTo(MARGIN, MARGIN);
          ctx.lineTo(edge + offset, MARGIN);
          const bumps = 5;
          const step = (bottom - MARGIN) / bumps;
          for (let i = 0; i < bumps; i++) {
            const y = MARGIN + step * i;
            ctx.bezierCurveTo(
              edge + offset + 74, y + step * 0.22,
              edge + offset + 74, y + step * 0.78,
              edge + offset, y + step
            );
          }
          ctx.lineTo(MARGIN, bottom);
          ctx.closePath();
          ctx.fill();
        };
        scallop(30, tint(0.45));
        scallop(0, accent);
      });
      break;

    case "goldcurve":
      clipToPanel(ctx, () => {
        // Tinted QR side behind a thick sweeping accent curve
        ctx.fillStyle = tint(0.14);
        ctx.beginPath();
        ctx.moveTo(620, MARGIN);
        ctx.lineTo(right, MARGIN);
        ctx.lineTo(right, bottom);
        ctx.lineTo(430, bottom);
        ctx.bezierCurveTo(560, 430, 660, 260, 620, MARGIN);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = accent;
        ctx.lineWidth = 34;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(620, MARGIN - 10);
        ctx.bezierCurveTo(660, 260, 560, 430, 430, bottom + 10);
        ctx.stroke();
      });
      break;

    case "cornercurve":
      clipToPanel(ctx, () => {
        // A tinted corner panel cut by one long diagonal curve,
        // edged with a solid accent sweep
        ctx.fillStyle = tint(0.18);
        ctx.beginPath();
        ctx.moveTo(470, MARGIN);
        ctx.lineTo(right, MARGIN);
        ctx.lineTo(right, bottom);
        ctx.lineTo(790, bottom);
        ctx.bezierCurveTo(720, 380, 560, 190, 470, MARGIN);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = accent;
        ctx.lineWidth = 26;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(470, MARGIN - 8);
        ctx.bezierCurveTo(560, 190, 720, 380, 790, bottom + 8);
        ctx.stroke();
      });
      break;

    case "elegant":
      // One fine vertical divider; nothing else, the space does the work
      ctx.strokeStyle = accent;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(back ? 330 : 452, 104);
      ctx.lineTo(back ? 330 : 452, H - 104);
      ctx.stroke();
      break;

    case "bottomwaves":
      clipToPanel(ctx, () => {
        // Three layered waves rolling along the bottom
        const waveLayer = (baseY: number, lift: number, fill: string) => {
          ctx.fillStyle = fill;
          ctx.beginPath();
          ctx.moveTo(MARGIN, baseY);
          ctx.bezierCurveTo(240, baseY - lift, 420, baseY + lift, 620, baseY - lift * 0.4);
          ctx.bezierCurveTo(790, baseY - lift * 1.1, 880, baseY + lift * 0.5, right, baseY - lift * 0.7);
          ctx.lineTo(right, bottom);
          ctx.lineTo(MARGIN, bottom);
          ctx.closePath();
          ctx.fill();
        };
        waveLayer(438, 64, tint(0.3));
        waveLayer(478, 58, tint(0.6));
        waveLayer(522, 52, accent);
      });
      break;

    case "chevronpanel":
      clipToPanel(ctx, () => {
        // Solid panel ending in a chevron point, tinted echo behind it;
        // narrower on the back so the brand line stays clear
        const base = back ? 300 : 470;
        const point = back ? 400 : 590;
        polygon(
          ctx,
          [[MARGIN, MARGIN], [base + 34, MARGIN], [point + 34, H / 2], [base + 34, bottom], [MARGIN, bottom]],
          tint(0.45)
        );
        polygon(
          ctx,
          [[MARGIN, MARGIN], [base, MARGIN], [point, H / 2], [base, bottom], [MARGIN, bottom]],
          accent
        );
      });
      break;

    case "curveduo":
      clipToPanel(ctx, () => {
        // Solid accent side split from the QR side by one long curve,
        // with a tinted echo of the curve on the open side
        const curveSide = (offset: number, fill: string) => {
          ctx.fillStyle = fill;
          ctx.beginPath();
          ctx.moveTo(560 + offset, MARGIN);
          ctx.lineTo(right, MARGIN);
          ctx.lineTo(right, bottom);
          ctx.lineTo(400 + offset, bottom);
          ctx.bezierCurveTo(500 + offset, 430, 640 + offset, 250, 560 + offset, MARGIN);
          ctx.closePath();
          ctx.fill();
        };
        curveSide(-36, tint(0.45));
        curveSide(0, accent);
      });
      break;

    case "hexagon":
      clipToPanel(ctx, () => {
        // Accent side panel; the QR sits in a hexagon frame cut from it.
        // On the back the hexagon centres behind the brand line.
        const cx = back ? W / 2 : 792;
        const cy = back ? 262 : 332;
        const r = back ? 168 : 178;
        if (!back) {
          ctx.fillStyle = accent;
          ctx.fillRect(612, MARGIN, right - 612, H - MARGIN * 2);
        }
        const hex = (radius: number) => {
          ctx.beginPath();
          for (let i = 0; i < 6; i++) {
            const angle = (Math.PI / 3) * i;
            const x = cx + Math.cos(angle) * radius;
            const y = cy + Math.sin(angle) * radius * 0.92;
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.closePath();
        };
        hex(r);
        ctx.fillStyle = o.bg;
        ctx.fill();
        hex(r);
        ctx.strokeStyle = back ? accent : line;
        ctx.lineWidth = 6;
        ctx.stroke();
        hex(r - 18);
        ctx.strokeStyle = accent;
        ctx.lineWidth = 2.5;
        ctx.stroke();
      });
      break;

    default:
      break;
  }
}

// "TAP TO CONNECT" with a small tap symbol, in the top right corner
function drawTap(
  ctx: CanvasRenderingContext2D,
  o: { textColor: string; ringColor: string; font: FontSpec }
) {
  const cx = RIGHT - 30;
  const cy = 104;
  const text = "TAP TO CONNECT";
  const size = 22;
  const spacing = 4;

  ctx.lineCap = "round";
  ctx.strokeStyle = o.ringColor;
  ctx.fillStyle = o.ringColor;

  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, 30, 0, Math.PI * 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx - 11, cy, 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 4;
  for (const radius of [9, 16, 23]) {
    ctx.beginPath();
    ctx.arc(cx - 11, cy, radius, -0.75, 0.75);
    ctx.stroke();
  }

  // Letter-spaced text, drawn one letter at a time so it looks the same everywhere
  ctx.font = `${o.font.nameWeight} ${size}px ${o.font.family}`;
  const letters = text.split("");
  const widths = letters.map((letter) => ctx.measureText(letter).width);
  const total = widths.reduce((sum, w) => sum + w, 0) + spacing * (letters.length - 1);
  let x = cx - 30 - 18 - total;
  ctx.fillStyle = o.textColor;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  letters.forEach((letter, index) => {
    ctx.fillText(letter, x, cy + size * 0.36);
    x += widths[index] + spacing;
  });
}

// The VibeLink logo and the web address, on one line (the back of the card only)
function drawBrand(
  ctx: CanvasRenderingContext2D,
  o: { x: number; y: number; color: string; font: FontSpec; logo: HTMLImageElement | null }
) {
  const logoSize = 54;
  const gap = 14;
  const textSize = 30;
  const text = "vibelink.name.ng";

  ctx.font = `${o.font.nameWeight} ${textSize}px ${o.font.family}`;
  const textWidth = ctx.measureText(text).width;
  const logoWidth = o.logo ? logoSize + gap : 0;
  let x = o.x - (logoWidth + textWidth) / 2;

  if (o.logo) {
    drawContain(ctx, o.logo, x, o.y - logoSize / 2, logoSize, logoSize);
    x += logoWidth;
  }

  ctx.fillStyle = o.color;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.font = `${o.font.nameWeight} ${textSize}px ${o.font.family}`;
  ctx.fillText(text, x, o.y + textSize * 0.35);
}

// A very small "POWERED BY VIBELINK" in capitals, always in the Compact font
function drawPowered(
  ctx: CanvasRenderingContext2D,
  o: {
    x: number;
    y: number;
    align: "left" | "center" | "right";
    color: string;
    font: FontSpec;
  }
) {
  const text = "POWERED BY VIBELINK";
  const size = 20;
  const spacing = 3;

  ctx.font = `${o.font.nameWeight} ${size}px ${o.font.family}`;
  const letters = text.split("");
  const widths = letters.map((letter) => ctx.measureText(letter).width);
  const total = widths.reduce((sum, w) => sum + w, 0) + spacing * (letters.length - 1);

  let x = o.x;
  if (o.align === "center") x = o.x - total / 2;
  if (o.align === "right") x = o.x - total;

  ctx.fillStyle = o.color;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  letters.forEach((letter, index) => {
    ctx.fillText(letter, x, o.y);
    x += widths[index] + spacing;
  });
}

// The QR code, with the small VibeLink logo in the middle (highest error correction)
function drawQr(
  ctx: CanvasRenderingContext2D,
  assets: CardAssets,
  x: number,
  y: number,
  size: number
) {
  if (!assets.qr) return;

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(assets.qr, x, y, size, size);

  const box = Math.round(size * 0.22);
  const bx = x + (size - box) / 2;
  const by = y + (size - box) / 2;
  roundedRect(ctx, bx, by, box, box, 10);
  ctx.fillStyle = "#FFFFFF";
  ctx.fill();
  if (assets.logo) {
    drawContain(ctx, assets.logo, bx + 6, by + 6, box - 12, box - 12);
  }
}

function drawQrTile(
  ctx: CanvasRenderingContext2D,
  assets: CardAssets,
  q: QrPlan,
  colors: { accent: string; bg: string; border: string }
) {
  const bw = q.border === "line" ? 2 : q.border === "panel" ? 10 : 8;
  const borderColor =
    q.border === "accent" ? colors.accent : q.border === "panel" ? colors.bg : colors.border;

  roundedRect(ctx, q.x, q.y, q.size, q.size, 30);
  ctx.fillStyle = borderColor;
  ctx.fill();

  roundedRect(ctx, q.x + bw, q.y + bw, q.size - bw * 2, q.size - bw * 2, 30 - bw);
  ctx.fillStyle = "#FFFFFF";
  ctx.fill();

  const pad = 14;
  drawQr(ctx, assets, q.x + bw + pad, q.y + bw + pad, q.size - (bw + pad) * 2);
}

// The fade layout washes the accent colour in from the bottom, so text low on
// the card sits on a blend of accent and background, not the plain background.
// Its colour is picked against that blend, at the height of the text, so it
// stays readable even when the accent is much lighter or darker than the card.
function fadePalette(design: CardDesign, y: number) {
  const bottom = H - MARGIN;
  const alpha = y <= 300 ? 0 : (0.4 * (y - 300)) / (bottom - 300);
  return cardPalette(blendHex(design.accent, design.bgColor, alpha));
}

export type FrontTextField = "name" | "title" | "company";

// What actually sits behind each front text line in this layout: the accent
// colour for lines on an accent band/banner/block, a tint of it for lines
// over a wash or pattern, the fade blend for the fade layout, otherwise the
// card colour. Used for the Auto colour and for the designer's readability
// warning.
export function frontFieldBackgrounds(
  design: CardDesign
): Record<FrontTextField, string> {
  const plan = PLANS[design.layout];
  const fade = design.layout === "fade";
  const fadeBg = blendHex(
    design.accent,
    design.bgColor,
    plan.companyY <= 300
      ? 0
      : (0.4 * (plan.companyY - 300)) / (H - MARGIN - 300)
  );
  const fieldBg = (
    onAccent: boolean | undefined,
    blend: number | undefined,
    // The fade wash only reaches the title and company lines
    faded: boolean
  ): string =>
    onAccent
      ? design.accent
      : blend !== undefined
        ? blendHex(design.accent, design.bgColor, blend)
        : faded
          ? fadeBg
          : design.bgColor;
  return {
    name: fieldBg(plan.nameOnAccent, plan.nameBlend, false),
    title: fieldBg(plan.titleOnAccent ?? plan.subOnAccent, plan.titleBlend, fade),
    company: fieldBg(
      plan.companyOnAccent ?? plan.subOnAccent,
      plan.companyBlend,
      fade
    ),
  };
}

// The Auto colour for each front line, exactly as drawFront picks it.
export function frontFieldAutoColors(
  design: CardDesign
): Record<FrontTextField, string> {
  const plan = PLANS[design.layout];
  const palette = cardPalette(design.bgColor);
  const onAccent = onColor(design.accent);
  const backgrounds = frontFieldBackgrounds(design);
  const subAuto = (
    onAccentField: boolean | undefined,
    blend: number | undefined,
    background: string
  ): string =>
    onAccentField
      ? onAccent
      : blend !== undefined
        ? cardPalette(background).muted
        : design.layout === "fade"
          ? fadePalette(design, plan.companyY).muted
          : palette.muted;
  return {
    name: plan.nameOnAccent
      ? onAccent
      : plan.nameBlend !== undefined
        ? cardPalette(backgrounds.name).text
        : palette.text,
    title: subAuto(
      plan.titleOnAccent ?? plan.subOnAccent,
      plan.titleBlend,
      backgrounds.title
    ),
    company: subAuto(
      plan.companyOnAccent ?? plan.subOnAccent,
      plan.companyBlend,
      backgrounds.company
    ),
  };
}

// ---------- The two sides ----------

function drawFront(ctx: CanvasRenderingContext2D, o: RenderOptions) {
  const { design, font, assets } = o;
  const basePlan = PLANS[design.layout];
  // The customer's text size: the three front lines grow or shrink together,
  // and the title and company move down a little so bigger text never overlaps.
  const textScale = clampTextScale(design.textScale ?? 1);
  const plan: FrontPlan = {
    ...basePlan,
    nameMax: Math.round(basePlan.nameMax * textScale),
    titleY: basePlan.titleY + Math.round((textScale - 1) * 14),
    companyY: basePlan.companyY + Math.round((textScale - 1) * 24),
  };
  const palette = cardPalette(design.bgColor);
  const accent = design.accent;
  const onAccent = onColor(accent);
  const fade = design.layout === "fade";

  paintBase(ctx, design.bgColor);
  drawDecor(ctx, plan.decor, accent, {
    bg: design.bgColor,
    displayName: design.displayName,
    font,
    side: "front",
  });

  // The tap line sits on the accent in some layouts and on a tint of it in
  // others; its colours are picked against whatever is behind it. The ring
  // stays accent unless that would vanish into the tint.
  const tapBg = plan.tapOnAccent
    ? accent
    : plan.tapBlend !== undefined
      ? blendHex(accent, design.bgColor, plan.tapBlend)
      : design.bgColor;
  const tapText = plan.tapOnAccent
    ? onAccent
    : plan.tapBlend !== undefined
      ? cardPalette(tapBg).text
      : palette.text;
  drawTap(ctx, {
    textColor: tapText,
    ringColor: plan.tapOnAccent
      ? onAccent
      : contrastRatio(accent, tapBg) >= 2
        ? accent
        : tapText,
    font,
  });

  const auto = frontFieldAutoColors(design);
  // The customer's own colour for a line wins over Auto. It is drawn exactly
  // as chosen; the designer warns when it is hard to read, but never blocks.
  const nameColor = normalizeHex(design.nameColor) ?? auto.name;
  const titleColor = normalizeHex(design.titleColor) ?? auto.title;
  const companyColor = normalizeHex(design.companyColor) ?? auto.company;

  drawName(ctx, design.displayName.trim() || "Your name", plan, font, nameColor);

  const title = design.title.trim();
  const company = design.company.trim();

  if (title) {
    drawLine(ctx, title, {
      x: plan.textX,
      y: plan.titleY,
      align: plan.align,
      weight: font.bodyWeight,
      family: font.family,
      maxSize: Math.round(34 * textScale),
      minSize: 22,
      maxWidth: plan.maxWidth,
      color: titleColor,
    });
  }

  if (design.showCompany && company) {
    drawLine(ctx, company, {
      x: plan.textX,
      y: title ? plan.companyY : plan.titleY,
      align: plan.align,
      weight: font.bodyWeight,
      family: font.family,
      maxSize: Math.round(30 * textScale),
      minSize: 20,
      maxWidth: plan.maxWidth,
      color: companyColor,
    });
  }

  drawQrTile(ctx, assets, plan.qr, {
    accent,
    bg: design.bgColor,
    border: palette.border,
  });

  const powered = POWERED[design.layout];
  drawPowered(ctx, {
    x: powered.x,
    y: powered.y,
    align: powered.align,
    color: powered.onAccent
      ? onAccent
      : powered.blend !== undefined
        ? cardPalette(blendHex(accent, design.bgColor, powered.blend)).muted
        : fade
          ? fadePalette(design, powered.y).muted
          : palette.muted,
    font: o.compactFont,
  });

  // The customer's own logo (Premium), drawn last so it is never hidden
  if (design.tier === "premium") {
    const rect = userLogoRect(design, assets.userLogo, "front");
    if (rect && assets.userLogo) {
      drawContain(ctx, assets.userLogo, rect.x, rect.y, rect.w, rect.h);
    }
  }
}

function drawBack(ctx: CanvasRenderingContext2D, o: RenderOptions) {
  const { design, font, assets } = o;
  const palette = cardPalette(design.bgColor);
  const decor = BACK_DECOR[design.layout];

  paintBase(ctx, design.bgColor);
  drawDecor(ctx, decor, design.accent, {
    bg: design.bgColor,
    displayName: design.displayName,
    font,
    side: "back",
  });

  // In the Stripe look the corner stripe crosses the lower left, so the text moves right
  const stripe = decor === "stripe";
  const cx = stripe ? W / 2 + 90 : W / 2;

  const fade = design.layout === "fade";

  drawBrand(ctx, {
    x: cx,
    y: 496,
    color: fade ? fadePalette(design, 496).text : palette.text,
    font,
    logo: assets.logo,
  });

  // A very small line, close under the web address
  drawLine(ctx, "Break the ice. Build real connections.", {
    x: cx,
    y: 548,
    align: "center",
    weight: font.bodyWeight,
    family: font.family,
    maxSize: TAGLINE_SIZE,
    minSize: 14,
    maxWidth: stripe ? 500 : 800,
    color: fade ? fadePalette(design, 548).muted : palette.muted,
  });

  // The customer's own logo on the back (Premium), drawn last so it is never hidden
  if (design.tier === "premium") {
    const rect = userLogoRect(design, assets.userLogo, "back");
    if (rect && assets.userLogo) {
      drawContain(ctx, assets.userLogo, rect.x, rect.y, rect.w, rect.h);
    }
  }
}

export function renderCard(
  canvas: HTMLCanvasElement,
  side: "front" | "back",
  options: RenderOptions
) {
  canvas.width = CARD_WIDTH;
  canvas.height = CARD_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  ctx.clearRect(0, 0, CARD_WIDTH, CARD_HEIGHT);
  if (side === "front") {
    drawFront(ctx, options);
  } else {
    drawBack(ctx, options);
  }
}