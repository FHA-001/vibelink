import {
  ACCENTS,
  CARD_HEIGHT,
  CARD_WIDTH,
  THEME_COLORS,
  type CardDesign,
} from "@/lib/card-design";

export type FontSpec = { family: string; nameWeight: number; bodyWeight: number };

export type CardAssets = {
  logo: HTMLImageElement | null;
  // A canvas holding the finished QR code
  qr: HTMLCanvasElement | null;
};

export type RenderOptions = {
  design: CardDesign;
  username: string;
  font: FontSpec;
  assets: CardAssets;
};

const W = CARD_WIDTH;
const H = CARD_HEIGHT;

// The printer cannot print on the thin edges of the card. Everything is drawn
// inside this margin (about 3 mm), so the plain card edge looks like a frame.
const MARGIN = 36;
const PANEL_RADIUS = 30;
const PAD = 56;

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
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number
) {
  const iw = img.naturalWidth || w;
  const ih = img.naturalHeight || h;
  const scale = Math.min(w / iw, h / ih);
  const dw = iw * scale;
  const dh = ih * scale;
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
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

function paintBase(ctx: CanvasRenderingContext2D, design: CardDesign) {
  const colors = THEME_COLORS[design.theme];

  // The blank card is white, so the unprinted edge stays white
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, W, H);

  roundedRect(ctx, MARGIN, MARGIN, W - MARGIN * 2, H - MARGIN * 2, PANEL_RADIUS);
  ctx.fillStyle = colors.bg;
  ctx.fill();

  if (design.theme === "light") {
    ctx.strokeStyle = colors.border;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}

type BrandOptions = {
  x: number;
  y: number;
  align: "left" | "center";
  color: string;
  font: FontSpec;
  logo: HTMLImageElement | null;
  backing?: boolean;
};

// The small VibeLink logo and the word "VibeLink"
function drawBrand(ctx: CanvasRenderingContext2D, o: BrandOptions) {
  const logoSize = 48;
  const gap = 14;
  const textSize = 34;
  const backingPad = o.backing ? 6 : 0;

  ctx.font = `${o.font.nameWeight} ${textSize}px ${o.font.family}`;
  const textWidth = ctx.measureText("VibeLink").width;
  const logoWidth = o.logo ? logoSize + backingPad * 2 + gap : 0;
  const total = logoWidth + textWidth;

  let x = o.align === "center" ? o.x - total / 2 : o.x;

  if (o.logo) {
    if (o.backing) {
      roundedRect(ctx, x, o.y - logoSize / 2 - backingPad, logoSize + backingPad * 2, logoSize + backingPad * 2, 12);
      ctx.fillStyle = "#FFFFFF";
      ctx.fill();
    }
    drawContain(ctx, o.logo, x + backingPad, o.y - logoSize / 2, logoSize, logoSize);
    x += logoWidth;
  }

  ctx.fillStyle = o.color;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.font = `${o.font.nameWeight} ${textSize}px ${o.font.family}`;
  ctx.fillText("VibeLink", x, o.y + textSize * 0.35);
}

type TapOptions = {
  x: number;
  y: number;
  align: "left" | "center";
  color: string;
  font: FontSpec;
};

// A small "tap" symbol and the line "Tap or scan to connect"
function drawTap(ctx: CanvasRenderingContext2D, o: TapOptions) {
  const text = "Tap or scan to connect";
  const size = 26;
  const iconWidth = 52;

  ctx.font = `${o.font.bodyWeight} ${size}px ${o.font.family}`;
  const total = iconWidth + ctx.measureText(text).width;
  const startX = o.align === "center" ? o.x - total / 2 : o.x;

  const cx = startX + 8;
  const cy = o.y - size * 0.35;

  ctx.strokeStyle = o.color;
  ctx.fillStyle = o.color;
  ctx.lineWidth = 4;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.arc(cx, cy, 4, 0, Math.PI * 2);
  ctx.fill();
  for (const radius of [12, 20, 28]) {
    ctx.beginPath();
    ctx.arc(cx, cy, radius, -0.8, 0.8);
    ctx.stroke();
  }

  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.font = `${o.font.bodyWeight} ${size}px ${o.font.family}`;
  ctx.fillText(text, startX + iconWidth, o.y);
}

function drawAccentBar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  color: string,
  align: "left" | "center"
) {
  const width = 72;
  const left = align === "center" ? x - width / 2 : x;
  roundedRect(ctx, left, y, width, 6, 3);
  ctx.fillStyle = color;
  ctx.fill();
}

// The QR code, with the small logo in the middle (the code uses the highest error correction)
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

function drawFront(ctx: CanvasRenderingContext2D, o: RenderOptions) {
  const { design, font, assets } = o;
  const colors = THEME_COLORS[design.theme];
  const accent = ACCENTS[design.accent];
  const left = MARGIN + PAD;
  const maxWidth = W - (MARGIN + PAD) * 2;
  const centered = design.layout === "centered";
  const bold = design.layout === "bold";
  const align: "left" | "center" = centered ? "center" : "left";
  const x = centered ? W / 2 : left;

  paintBase(ctx, design);

  if (bold) {
    ctx.save();
    roundedRect(ctx, MARGIN, MARGIN, W - MARGIN * 2, H - MARGIN * 2, PANEL_RADIUS);
    ctx.clip();
    ctx.fillStyle = accent.hex;
    ctx.fillRect(MARGIN, MARGIN, W - MARGIN * 2, 200);
    ctx.restore();
  }

  drawBrand(ctx, {
    x,
    y: bold ? 112 : centered ? 112 : 116,
    align,
    color: bold ? accent.onAccent : colors.text,
    font,
    logo: assets.logo,
    backing: bold,
  });

  let nameY = 300;
  if (centered) nameY = 290;
  if (bold) nameY = 340;

  if (!bold) {
    drawAccentBar(ctx, x, centered ? 316 : 214, accent.hex, align);
  }

  const name = design.displayName.trim() || "Your name";
  drawLine(ctx, name, {
    x,
    y: nameY,
    align,
    weight: font.nameWeight,
    family: font.family,
    maxSize: bold ? 72 : 68,
    minSize: 34,
    maxWidth,
    color: colors.text,
  });

  let y = nameY;
  const title = design.title.trim();
  if (title) {
    y += centered ? 56 : 52;
    drawLine(ctx, title, {
      x,
      y,
      align,
      weight: font.bodyWeight,
      family: font.family,
      maxSize: 34,
      minSize: 22,
      maxWidth,
      color: colors.muted,
    });
  }

  const company = design.company.trim();
  if (design.showCompany && company) {
    y += 46;
    drawLine(ctx, company, {
      x,
      y,
      align,
      weight: font.bodyWeight,
      family: font.family,
      maxSize: 30,
      minSize: 20,
      maxWidth,
      color: colors.muted,
    });
  }

  drawTap(ctx, { x, y: 556, align, color: colors.muted, font });
}

function drawBack(ctx: CanvasRenderingContext2D, o: RenderOptions) {
  const { design, username, font, assets } = o;
  const colors = THEME_COLORS[design.theme];
  const accent = ACCENTS[design.accent];
  const centered = design.layout === "centered";
  const urlText = `vibelink.name.ng/u/${username}`;

  paintBase(ctx, design);

  if (centered) {
    const tile = 280;
    const tileX = (W - tile) / 2;
    const tileY = MARGIN + 36;

    roundedRect(ctx, tileX, tileY, tile, tile, 24);
    ctx.fillStyle = "#FFFFFF";
    ctx.fill();
    drawQr(ctx, assets, tileX + 20, tileY + 20, tile - 40);

    drawLine(ctx, "Scan or tap to connect", {
      x: W / 2,
      y: 412,
      align: "center",
      weight: font.nameWeight,
      family: font.family,
      maxSize: 38,
      minSize: 26,
      maxWidth: W - (MARGIN + PAD) * 2,
      color: colors.text,
    });
    drawLine(ctx, urlText, {
      x: W / 2,
      y: 458,
      align: "center",
      weight: font.bodyWeight,
      family: font.family,
      maxSize: 28,
      minSize: 18,
      maxWidth: W - (MARGIN + PAD) * 2,
      color: colors.muted,
    });
    drawBrand(ctx, {
      x: W / 2,
      y: 536,
      align: "center",
      color: colors.text,
      font,
      logo: assets.logo,
    });
    return;
  }

  const left = MARGIN + PAD;
  const tile = 330;
  const tileY = (H - tile) / 2;

  roundedRect(ctx, left, tileY, tile, tile, 26);
  ctx.fillStyle = "#FFFFFF";
  ctx.fill();
  if (design.theme === "light") {
    ctx.strokeStyle = colors.border;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  drawQr(ctx, assets, left + 24, tileY + 24, tile - 48);

  const textX = left + tile + 56;
  const textWidth = W - MARGIN - PAD - textX;

  drawLine(ctx, "Scan or tap", {
    x: textX,
    y: 246,
    align: "left",
    weight: font.nameWeight,
    family: font.family,
    maxSize: 48,
    minSize: 30,
    maxWidth: textWidth,
    color: colors.text,
  });
  drawLine(ctx, "to connect", {
    x: textX,
    y: 302,
    align: "left",
    weight: font.nameWeight,
    family: font.family,
    maxSize: 48,
    minSize: 30,
    maxWidth: textWidth,
    color: colors.text,
  });
  drawAccentBar(ctx, textX, 334, accent.hex, "left");
  drawLine(ctx, urlText, {
    x: textX,
    y: 392,
    align: "left",
    weight: font.bodyWeight,
    family: font.family,
    maxSize: 28,
    minSize: 16,
    maxWidth: textWidth,
    color: colors.muted,
  });
  drawBrand(ctx, {
    x: textX,
    y: 508,
    align: "left",
    color: colors.text,
    font,
    logo: assets.logo,
  });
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