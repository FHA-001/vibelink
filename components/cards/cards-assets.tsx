import { createRoot } from "react-dom/client";
import { QRCodeCanvas } from "qrcode.react";
import { CARD_HEIGHT, CARD_WIDTH, cardQrUrl, type CardDesign } from "@/lib/card-design";
import { CARD_MARGIN, CARD_PANEL_RADIUS, renderCard } from "@/lib/card-render";
import { CARD_FONTS, ensureCardFont } from "./card-fonts";

// Helpers shared by the card designer and the admin page, so a card always
// looks the same wherever it is drawn.

let brandLogoPromise: Promise<HTMLImageElement | null> | null = null;

export function loadBrandLogo(): Promise<HTMLImageElement | null> {
  if (!brandLogoPromise) {
    brandLogoPromise = new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      // The high-resolution version of the same mark, so the logo on the
      // back of the printed card (and in the QR centre) stays crisp
      img.src = "/new-logo.png";
    });
  }
  return brandLogoPromise;
}

export type Decoded = {
  source: CanvasImageSource;
  width: number;
  height: number;
  release: () => void;
};

// Opens a picture in memory. This never asks the browser to load a web address,
// so it works under strict security rules that block blob: and data: pictures.
export async function decodeImage(blob: Blob): Promise<Decoded> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(blob);
      if (bitmap.width > 0 && bitmap.height > 0) {
        return {
          source: bitmap,
          width: bitmap.width,
          height: bitmap.height,
          release: () => bitmap.close(),
        };
      }
      bitmap.close();
    } catch {
      // Fall through to the older way below
    }
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("We could not read that file."));
    reader.readAsDataURL(blob);
  });
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () =>
      reject(new Error("That file could not be opened as a picture. Try a PNG or JPEG."));
    el.src = dataUrl;
  });
  if (!img.naturalWidth || !img.naturalHeight) {
    throw new Error("That file could not be opened as a picture. Try a PNG or JPEG.");
  }
  return { source: img, width: img.naturalWidth, height: img.naturalHeight, release: () => {} };
}

// Turns the saved logo text back into a picture the card can draw
export async function logoToCanvas(dataUrl: string): Promise<HTMLCanvasElement | null> {
  const match = /^data:(image\/(?:png|jpeg|webp));base64,(.+)$/.exec(dataUrl);
  if (!match) return null;

  let blob: Blob;
  try {
    const binary = atob(match[2]);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    blob = new Blob([bytes], { type: match[1] });
  } catch {
    return null;
  }

  const decoded = await decodeImage(blob);
  try {
    const canvas = document.createElement("canvas");
    canvas.width = decoded.width;
    canvas.height = decoded.height;
    canvas.getContext("2d")?.drawImage(decoded.source, 0, 0);
    return canvas;
  } finally {
    decoded.release();
  }
}

// Draws a QR code on a canvas that is never shown, and returns a copy of it
export async function makeQrCanvas(value: string): Promise<HTMLCanvasElement | null> {
  const host = document.createElement("div");
  host.setAttribute("aria-hidden", "true");
  host.style.cssText =
    "position:fixed;left:-10000px;top:0;width:512px;height:512px;overflow:hidden;pointer-events:none";
  document.body.appendChild(host);

  const root = createRoot(host);
  try {
    root.render(
      <QRCodeCanvas
        value={value}
        size={512}
        level="H"
        includeMargin={false}
        fgColor="#182D3A"
        bgColor="#FFFFFF"
      />
    );

    // Wait until React has mounted the canvas and painted the code onto it
    for (let attempt = 0; attempt < 40; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 25));
      const canvas = host.querySelector("canvas");
      const ctx = canvas?.getContext("2d");
      if (!canvas || !ctx || canvas.width === 0) continue;

      // An unpainted canvas is fully transparent. A painted QR code starts with a solid pixel.
      if (ctx.getImageData(0, 0, 1, 1).data[3] > 0) {
        const copy = document.createElement("canvas");
        copy.width = canvas.width;
        copy.height = canvas.height;
        copy.getContext("2d")?.drawImage(canvas, 0, 0);
        return copy;
      }
    }
    return null;
  } finally {
    root.unmount();
    host.remove();
  }
}

// Draws both sides of a saved design exactly as the customer saw them
export async function renderDesign(
  design: CardDesign,
  username: string
): Promise<{ front: HTMLCanvasElement; back: HTMLCanvasElement }> {
  const font = CARD_FONTS[design.font];
  const compactFont = CARD_FONTS.compact;
  await Promise.all([ensureCardFont(font), ensureCardFont(compactFont)]);

  const [logo, qr, userLogo] = await Promise.all([
    loadBrandLogo(),
    makeQrCanvas(cardQrUrl(username)),
    design.tier === "premium" && design.logoData
      ? logoToCanvas(design.logoData)
      : Promise.resolve(null),
  ]);

  if (!qr) {
    throw new Error("Could not draw the QR code");
  }

  const options = { design, username, font, compactFont, assets: { logo, userLogo, qr } };
  const front = document.createElement("canvas");
  const back = document.createElement("canvas");
  renderCard(front, "front", options);
  renderCard(back, "back", options);
  return { front, back };
}

// Cuts a rendered card down to the printable area: the plain white edge is
// removed and the rounded corners stay transparent, so the PNG can go
// straight to the printer without printing white on the card edge.
export function cardPanelCanvas(source: HTMLCanvasElement): HTMLCanvasElement {
  const w = CARD_WIDTH - CARD_MARGIN * 2;
  const h = CARD_HEIGHT - CARD_MARGIN * 2;
  const out = document.createElement("canvas");
  out.width = w;
  out.height = h;
  const ctx = out.getContext("2d");
  if (!ctx) return out;

  ctx.beginPath();
  ctx.roundRect(0, 0, w, h, CARD_PANEL_RADIUS);
  ctx.clip();
  ctx.drawImage(source, -CARD_MARGIN, -CARD_MARGIN);
  return out;
}

export function downloadCardCanvas(source: HTMLCanvasElement | null, filename: string) {
  if (!source) return;
  cardPanelCanvas(source).toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, "image/png");
}

// Saves the front, then the back a moment later (browsers can block two downloads at once)
export function downloadCardPair(
  front: HTMLCanvasElement | null,
  back: HTMLCanvasElement | null,
  username: string
) {
  downloadCardCanvas(front, `vibelink-card-${username}-front.png`);
  setTimeout(() => downloadCardCanvas(back, `vibelink-card-${username}-back.png`), 500);
}