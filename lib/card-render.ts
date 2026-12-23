import {
  CARD_HEIGHT,
  CARD_WIDTH,
  cardPalette,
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
  | "bar-top";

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
  nameOnAccent?: boolean;
  subOnAccent?: boolean;
  tapOnAccent?: boolean;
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
};

// "POWERED BY VIBELINK" sits at the bottom of the front, placed so it never meets the decoration
const POWERED: Record<
  CardLayout,
  { x: number; y: number; align: "left" | "center" | "right"; onAccent?: boolean }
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
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

// Where the customer's logo sits on the front or the back of the card,
// always kept inside the printable area. The back returns nothing when it is switched off.
export function userLogoRect(
  design: CardDesign,
  img: LogoSource | null,
  side: "front" | "back" = "front"
): { x: number; y: number; w: number; h: number } | null {
  if (!design.logoData || !img) return null;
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

function drawAccentBar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string
) {
  roundedRect(ctx, x, y, w, h, Math.min(3, h / 2));
  ctx.fillStyle = color;
  ctx.fill();
}

function drawDecor(
  ctx: CanvasRenderingContext2D,
  decor: Decor,
  accent: string
) {
  const right = W - MARGIN;
  const bottom = H - MARGIN;
  const line = accent.toUpperCase() === GOLD ? TEAL : GOLD;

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
      drawAccentBar(ctx, W / 2 - 36, 300, 72, 6, accent);
      break;

    case "bar-left":
      drawAccentBar(ctx, LEFT, 268, 6, 184, accent);
      break;

    case "bar-top":
      drawAccentBar(ctx, LEFT + 326, 244, 72, 6, accent);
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
  const logoSize = 46;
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

// ---------- The two sides ----------

function drawFront(ctx: CanvasRenderingContext2D, o: RenderOptions) {
  const { design, font, assets } = o;
  const plan = PLANS[design.layout];
  const palette = cardPalette(design.bgColor);
  const accent = design.accent;
  const onAccent = onColor(accent);

  paintBase(ctx, design.bgColor);
  drawDecor(ctx, plan.decor, accent);

  drawTap(ctx, {
    textColor: plan.tapOnAccent ? onAccent : palette.text,
    ringColor: plan.tapOnAccent ? onAccent : accent,
    font,
  });

  const nameColor = plan.nameOnAccent ? onAccent : palette.text;
  const subColor = plan.subOnAccent ? onAccent : palette.muted;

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
      maxSize: 34,
      minSize: 22,
      maxWidth: plan.maxWidth,
      color: subColor,
    });
  }

  if (design.showCompany && company) {
    drawLine(ctx, company, {
      x: plan.textX,
      y: title ? plan.companyY : plan.titleY,
      align: plan.align,
      weight: font.bodyWeight,
      family: font.family,
      maxSize: 30,
      minSize: 20,
      maxWidth: plan.maxWidth,
      color: subColor,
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
    color: powered.onAccent ? onAccent : palette.muted,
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
  drawDecor(ctx, decor, design.accent);

  // In the Stripe layout the corner stripe crosses the lower left, so the text moves right
  const stripe = decor === "stripe";
  const cx = stripe ? W / 2 + 90 : W / 2;

  drawBrand(ctx, {
    x: cx,
    y: 496,
    color: palette.text,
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
    color: palette.muted,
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