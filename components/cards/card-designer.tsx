"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Download, ImagePlus, Loader2, Save, Trash2 } from "lucide-react";
import { QRCodeCanvas } from "qrcode.react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "@/components/ui/use-toast";
import { cn } from "@/lib/utils";
import { CARD_PRICES, formatNaira } from "@/lib/card-pricing";
import {
  ACCENT_SWATCHES,
  BG_SWATCHES,
  CARD_HEIGHT,
  CARD_TIERS,
  CARD_WIDTH,
  ESSENTIAL_ACCENTS,
  ESSENTIAL_BACKGROUNDS,
  ESSENTIAL_FONTS,
  ESSENTIAL_LAYOUTS,
  FONT_KEYS,
  LAYOUTS,
  LAYOUT_LABELS,
  LOGO_MAX_CHARS,
  TEXT_LIMITS,
  TIER_LABELS,
  cardQrUrl,
  coerceToTier,
  normalizeHex,
  saveMyCardDesign,
  type CardDesign,
  type CardFontKey,
  type CardLayout,
  type CardTier,
} from "@/lib/card-design";
import { renderCard, userLogoRect, type LogoSource } from "@/lib/card-render";
import { CARD_FONTS, ensureCardFont } from "./card-fonts";

type Props = {
  username: string;
  initial: CardDesign;
  // Only the admin can download the print files for now
  isAdmin: boolean;
};

const TIER_SUMMARY: Record<CardTier, string[]> = {
  essential: [
    "3 layouts and 4 fonts",
    "Light or dark card, 6 accent colours",
    "Your name, title and QR code",
  ],
  premium: [
    "Upload your logo and place it anywhere",
    "9 layouts and 10 fonts",
    "Any colour for the whole card",
  ],
};

let logoPromise: Promise<HTMLImageElement | null> | null = null;

function loadBrandLogo(): Promise<HTMLImageElement | null> {
  if (!logoPromise) {
    logoPromise = new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = "/logo-mark.png";
    });
  }
  return logoPromise;
}

type Decoded = {
  source: CanvasImageSource;
  width: number;
  height: number;
  release: () => void;
};

// Opens a picture in memory. This never asks the browser to load a web address,
// so it works under strict security rules that block blob: and data: pictures.
async function decodeImage(blob: Blob): Promise<Decoded> {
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

// Shrinks the picture and re-saves it as a clean PNG, which also removes any hidden picture data
async function fileToLogoData(file: File): Promise<string> {
  if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
    throw new Error("Please use a PNG, JPEG or WebP image.");
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error("The image must be smaller than 5 MB.");
  }

  const decoded = await decodeImage(file);
  try {
    for (const max of [500, 360, 260]) {
      const scale = Math.min(1, max / Math.max(decoded.width, decoded.height));
      const w = Math.max(1, Math.round(decoded.width * scale));
      const h = Math.max(1, Math.round(decoded.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("We could not process that image.");
      ctx.drawImage(decoded.source, 0, 0, w, h);
      const data = canvas.toDataURL("image/png");
      if (data.length <= LOGO_MAX_CHARS) return data;
    }
    throw new Error("That image is too detailed. Try a simpler logo or a smaller file.");
  } finally {
    decoded.release();
  }
}

// Turns the saved logo text back into a picture the card can draw
async function logoToCanvas(dataUrl: string): Promise<HTMLCanvasElement | null> {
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

function Choice({
  selected,
  onClick,
  children,
  style,
}: {
  selected: boolean;
  onClick: () => void;
  children: React.ReactNode;
  style?: React.CSSProperties;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      style={style}
      className={cn(
        "rounded-xl border px-3.5 py-2 text-sm font-medium transition-colors",
        selected
          ? "border-primary bg-primary/15 text-navy"
          : "border-border text-muted-foreground hover:text-navy"
      )}
    >
      {children}
    </button>
  );
}

function ColourPicker({
  label,
  value,
  swatches,
  onChange,
}: {
  label: string;
  value: string;
  swatches: string[];
  onChange: (hex: string) => void;
}) {
  const [text, setText] = useState(value);

  useEffect(() => {
    setText(value);
  }, [value]);

  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      <div className="grid grid-cols-6 gap-2 sm:grid-cols-9">
        {swatches.map((hex) => {
          const selected = hex.toUpperCase() === value.toUpperCase();
          return (
            <button
              key={hex}
              type="button"
              aria-label={`${label} ${hex}`}
              aria-pressed={selected}
              onClick={() => onChange(hex)}
              style={{ backgroundColor: hex }}
              className={cn(
                "aspect-square rounded-lg border transition-shadow",
                selected ? "border-navy ring-2 ring-primary/50" : "border-border"
              )}
            />
          );
        })}
      </div>
      <div className="flex items-center gap-2">
        <input
          type="color"
          aria-label={`${label}, pick any colour`}
          value={value.toLowerCase()}
          onChange={(e) => {
            const hex = normalizeHex(e.target.value);
            if (hex) onChange(hex);
          }}
          className="h-10 w-12 cursor-pointer rounded-lg border border-input bg-card p-1"
        />
        <Input
          value={text}
          maxLength={7}
          placeholder="#RRGGBB"
          aria-label={`${label} as a hex code`}
          onChange={(e) => {
            setText(e.target.value);
            const hex = normalizeHex(e.target.value);
            if (hex) onChange(hex);
          }}
          className="w-32"
        />
      </div>
    </div>
  );
}

function downloadCanvas(canvas: HTMLCanvasElement | null, filename: string) {
  if (!canvas) return;
  canvas.toBlob((blob) => {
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

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

export function CardDesigner({ username, initial, isAdmin }: Props) {
  const [design, setDesign] = useState<CardDesign>(initial);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [userLogo, setUserLogo] = useState<LogoSource | null>(null);
  const [moveMode, setMoveMode] = useState(false);
  const [uploading, setUploading] = useState(false);

  const frontRef = useRef<HTMLCanvasElement>(null);
  const backRef = useRef<HTMLCanvasElement>(null);
  const qrRef = useRef<HTMLCanvasElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const premiumBackup = useRef<CardDesign | null>(null);
  const dragRef = useRef<{ dx: number; dy: number } | null>(null);

  const premium = design.tier === "premium";

  const update = <K extends keyof CardDesign>(key: K, value: CardDesign[K]) => {
    setDesign((prev) => ({ ...prev, [key]: value }));
    setDirty(true);
  };

  // Load the picture for the customer's own logo
  useEffect(() => {
    if (!design.logoData) {
      setUserLogo(null);
      return;
    }
    let cancelled = false;
    logoToCanvas(design.logoData)
      .then((canvas) => {
        if (!cancelled) setUserLogo(canvas);
      })
      .catch(() => {
        if (!cancelled) setUserLogo(null);
      });
    return () => {
      cancelled = true;
    };
  }, [design.logoData]);

  // Draw both sides whenever a choice changes
  useEffect(() => {
    let cancelled = false;

    (async () => {
      const font = CARD_FONTS[design.font];
      await ensureCardFont(font);
      const logo = await loadBrandLogo();
      if (cancelled) return;

      const options = {
        design,
        username,
        font,
        assets: { logo, userLogo, qr: qrRef.current },
      };
      if (frontRef.current) renderCard(frontRef.current, "front", options);
      if (backRef.current) renderCard(backRef.current, "back", options);
    })();

    return () => {
      cancelled = true;
    };
  }, [design, username, userLogo]);

  const chooseTier = (tier: CardTier) => {
    if (tier === design.tier) return;

    if (tier === "essential") {
      premiumBackup.current = design;
      const next = coerceToTier(design, "essential");
      const changed =
        next.layout !== design.layout ||
        next.font !== design.font ||
        next.bgColor !== design.bgColor ||
        next.accent !== design.accent ||
        !!design.logoData;
      setDesign(next);
      setMoveMode(false);
      if (changed) {
        toast({
          title: "Switched to Essential",
          description: "Premium-only choices were reset. Switch back to Premium to get them back.",
        });
      }
    } else {
      const backup = premiumBackup.current;
      setDesign(
        backup
          ? {
              ...backup,
              tier: "premium",
              displayName: design.displayName,
              title: design.title,
              company: design.company,
              showCompany: design.showCompany,
            }
          : { ...design, tier: "premium" }
      );
    }
    setDirty(true);
  };

  const handleLogoFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setUploading(true);
    try {
      const data = await fileToLogoData(file);
      update("logoData", data);
    } catch (error) {
      toast({
        title: "Could not use that logo",
        description: error instanceof Error ? error.message : "Please try another image.",
        variant: "destructive",
      });
    } finally {
      setUploading(false);
    }
  };

  const toCardPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * CARD_WIDTH,
      y: ((e.clientY - r.top) / r.height) * CARD_HEIGHT,
    };
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!premium || !userLogo) return;
    if (e.pointerType !== "mouse" && !moveMode) return;

    const rect = userLogoRect(design, userLogo);
    if (!rect) return;

    const p = toCardPoint(e);
    const pad = 16;
    if (
      p.x < rect.x - pad ||
      p.x > rect.x + rect.w + pad ||
      p.y < rect.y - pad ||
      p.y > rect.y + rect.h + pad
    ) {
      return;
    }

    dragRef.current = { dx: p.x - (rect.x + rect.w / 2), dy: p.y - (rect.y + rect.h / 2) };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const p = toCardPoint(e);
    setDesign((prev) => ({
      ...prev,
      logoX: clamp01((p.x - drag.dx) / CARD_WIDTH),
      logoY: clamp01((p.y - drag.dy) / CARD_HEIGHT),
    }));
    setDirty(true);
  };

  const onPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    dragRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Nothing to release
    }
  };

  const handleSave = async () => {
    if (!design.displayName.trim()) {
      toast({
        title: "Add the name for your card",
        description: "The name is the main line on the front.",
        variant: "destructive",
      });
      return;
    }

    setSaving(true);
    const result = await saveMyCardDesign(design);
    setSaving(false);

    if (result.success) {
      setDirty(false);
      toast({
        title: "Design saved",
        description: "It will be ready for you when card orders open.",
      });
    } else {
      toast({
        title: "Could not save your design",
        description: result.error || "Please try again.",
        variant: "destructive",
      });
    }
  };

  const layouts: readonly CardLayout[] = premium ? LAYOUTS : ESSENTIAL_LAYOUTS;
  const fonts: readonly CardFontKey[] = premium ? FONT_KEYS : ESSENTIAL_FONTS;

  return (
    <div className="space-y-8">
      {/* Card type */}
      <section aria-labelledby="type-heading">
        <h2 id="type-heading" className="font-heading text-lg font-semibold">
          Choose your card type
        </h2>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          {CARD_TIERS.map((tier) => {
            const selected = design.tier === tier;
            return (
              <button
                key={tier}
                type="button"
                aria-pressed={selected}
                onClick={() => chooseTier(tier)}
                className={cn(
                  "rounded-2xl border bg-card p-5 text-left shadow-sm transition-colors",
                  selected ? "border-primary ring-2 ring-primary/30" : "border-border hover:border-primary/50"
                )}
              >
                <span className="flex items-center justify-between gap-3">
                  <span className="font-heading text-lg font-semibold">{TIER_LABELS[tier]}</span>
                  <span
                    className={cn(
                      "flex size-6 items-center justify-center rounded-full border",
                      selected ? "border-primary bg-primary text-primary-foreground" : "border-border"
                    )}
                    aria-hidden="true"
                  >
                    {selected && <Check className="size-4" />}
                  </span>
                </span>
                <span className="mt-1 block font-heading text-2xl font-semibold text-navy">
                  {formatNaira(CARD_PRICES[tier])}
                  <span className="ml-2 text-sm font-normal text-muted-foreground">per card</span>
                </span>
                <span className="mt-3 block space-y-1 text-sm text-muted-foreground">
                  {tier === "premium" && <span className="block font-medium text-foreground">Everything in Essential, plus:</span>}
                  {TIER_SUMMARY[tier].map((line) => (
                    <span key={line} className="block">
                      {line}
                    </span>
                  ))}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:items-start">
        {/* Controls */}
        <div className="space-y-7 rounded-3xl border border-border bg-card p-5 shadow-md sm:p-7">
          <section aria-labelledby="look-heading" className="space-y-5">
            <h2 id="look-heading" className="font-heading text-lg font-semibold">
              Look
            </h2>

            <div className="space-y-2">
              <Label>Layout</Label>
              <div className="flex flex-wrap gap-2">
                {layouts.map((layout) => (
                  <Choice
                    key={layout}
                    selected={design.layout === layout}
                    onClick={() => update("layout", layout)}
                  >
                    {LAYOUT_LABELS[layout]}
                  </Choice>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <Label>Font</Label>
              <div className="flex flex-wrap gap-2">
                {fonts.map((key) => (
                  <Choice
                    key={key}
                    selected={design.font === key}
                    onClick={() => update("font", key)}
                    style={{ fontFamily: CARD_FONTS[key].family }}
                  >
                    {CARD_FONTS[key].label}
                  </Choice>
                ))}
              </div>
            </div>

            {premium ? (
              <>
                <ColourPicker
                  label="Card colour"
                  value={design.bgColor}
                  swatches={BG_SWATCHES}
                  onChange={(hex) => update("bgColor", hex)}
                />
                <ColourPicker
                  label="Accent colour"
                  value={design.accent}
                  swatches={ACCENT_SWATCHES}
                  onChange={(hex) => update("accent", hex)}
                />
              </>
            ) : (
              <>
                <div className="space-y-2">
                  <Label>Card colour</Label>
                  <div className="flex flex-wrap gap-2">
                    {ESSENTIAL_BACKGROUNDS.map((bg) => (
                      <Choice
                        key={bg.hex}
                        selected={design.bgColor.toUpperCase() === bg.hex}
                        onClick={() => update("bgColor", bg.hex)}
                      >
                        {bg.label}
                      </Choice>
                    ))}
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>Accent colour</Label>
                  <div className="flex flex-wrap gap-3">
                    {ESSENTIAL_ACCENTS.map((accent) => (
                      <button
                        key={accent.hex}
                        type="button"
                        aria-label={accent.label}
                        aria-pressed={design.accent.toUpperCase() === accent.hex}
                        onClick={() => update("accent", accent.hex)}
                        style={{ backgroundColor: accent.hex }}
                        className={cn(
                          "size-9 rounded-full border-2 transition-shadow",
                          design.accent.toUpperCase() === accent.hex
                            ? "border-navy ring-2 ring-primary/40"
                            : "border-transparent"
                        )}
                      />
                    ))}
                  </div>
                </div>
                <p className="rounded-xl bg-primary/10 p-3 text-xs leading-relaxed text-foreground">
                  Want your own logo, 9 layouts, 10 fonts and any colour for the whole card? Choose
                  Premium above.
                </p>
              </>
            )}
          </section>

          {premium && (
            <section aria-labelledby="logo-heading" className="space-y-4">
              <h2 id="logo-heading" className="font-heading text-lg font-semibold">
                Your logo
              </h2>

              <input
                ref={fileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={handleLogoFile}
              />

              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => fileRef.current?.click()}
                  disabled={uploading}
                >
                  {uploading ? (
                    <Loader2 className="animate-spin" aria-hidden="true" />
                  ) : (
                    <ImagePlus aria-hidden="true" />
                  )}
                  {design.logoData ? "Change logo" : "Upload logo"}
                </Button>
                {design.logoData && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      update("logoData", null);
                      setMoveMode(false);
                    }}
                  >
                    <Trash2 aria-hidden="true" />
                    Remove
                  </Button>
                )}
              </div>
              <p className="text-xs text-muted-foreground">
                PNG, JPEG or WebP, up to 5 MB. A logo with a transparent background looks best. Only
                upload a logo you have the right to use.
              </p>

              {design.logoData && (
                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="logo-size">Size</Label>
                    <input
                      id="logo-size"
                      type="range"
                      min={0.05}
                      max={0.5}
                      step={0.01}
                      value={design.logoScale}
                      onChange={(e) => update("logoScale", Number(e.target.value))}
                      className="w-full accent-primary"
                    />
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="logo-x">Left to right</Label>
                      <input
                        id="logo-x"
                        type="range"
                        min={0}
                        max={1}
                        step={0.005}
                        value={design.logoX}
                        onChange={(e) => update("logoX", Number(e.target.value))}
                        className="w-full accent-primary"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="logo-y">Up and down</Label>
                      <input
                        id="logo-y"
                        type="range"
                        min={0}
                        max={1}
                        step={0.005}
                        value={design.logoY}
                        onChange={(e) => update("logoY", Number(e.target.value))}
                        className="w-full accent-primary"
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <Choice selected={moveMode} onClick={() => setMoveMode((v) => !v)}>
                      {moveMode ? "Dragging is on" : "Drag the logo on the card"}
                    </Choice>
                    <p className="text-xs text-muted-foreground">
                      On a phone, turn dragging on, then move the logo with your finger. Turn it off
                      to scroll again.
                    </p>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    The logo is kept inside the printable area. Check that it does not cover your name
                    or the QR code.
                  </p>
                </div>
              )}
            </section>
          )}

          <section aria-labelledby="text-heading" className="space-y-4">
            <h2 id="text-heading" className="font-heading text-lg font-semibold">
              Your details
            </h2>

            <div className="space-y-2">
              <Label htmlFor="card-name">Name on the card</Label>
              <Input
                id="card-name"
                value={design.displayName}
                maxLength={TEXT_LIMITS.name}
                onChange={(e) => update("displayName", e.target.value)}
                placeholder="Your full name"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="card-title">Title (optional)</Label>
              <Input
                id="card-title"
                value={design.title}
                maxLength={TEXT_LIMITS.title}
                onChange={(e) => update("title", e.target.value)}
                placeholder="For example: Product Designer"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="card-company">Company or school (optional)</Label>
              <Input
                id="card-company"
                value={design.company}
                maxLength={TEXT_LIMITS.company}
                onChange={(e) => update("company", e.target.value)}
                placeholder="For example: Company Ltd"
              />
            </div>

            <label className="flex items-center gap-3 text-sm">
              <input
                type="checkbox"
                checked={design.showCompany}
                onChange={(e) => update("showCompany", e.target.checked)}
                className="size-4 rounded border-border"
              />
              Show the company or school on the card
            </label>
          </section>

          {/* Price and save */}
          <section
            aria-labelledby="summary-heading"
            className="space-y-4 rounded-2xl border border-border bg-background p-4 sm:p-5"
          >
            <h2 id="summary-heading" className="sr-only">
              Your card and price
            </h2>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="text-sm text-muted-foreground">
                Your card: <span className="font-semibold text-navy">{TIER_LABELS[design.tier]}</span>
              </p>
              <p className="font-heading text-2xl font-semibold text-navy">
                {formatNaira(CARD_PRICES[design.tier])}
                <span className="ml-2 text-sm font-normal text-muted-foreground">per card</span>
              </p>
            </div>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Delivery is charged separately. Orders are not open yet, and saving your design does not
              charge you anything.
            </p>

            <Button type="button" size="lg" className="w-full" onClick={handleSave} disabled={saving}>
              {saving ? (
                <Loader2 className="animate-spin" aria-hidden="true" />
              ) : (
                <Save aria-hidden="true" />
              )}
              {dirty ? "Save my design" : "Save design"}
            </Button>

            {isAdmin && (
              <div className="grid grid-cols-2 gap-3">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => downloadCanvas(frontRef.current, `vibelink-card-${username}-front.png`)}
                >
                  <Download aria-hidden="true" />
                  Front PNG
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => downloadCanvas(backRef.current, `vibelink-card-${username}-back.png`)}
                >
                  <Download aria-hidden="true" />
                  Back PNG
                </Button>
              </div>
            )}
          </section>
        </div>

        {/* Live preview */}
        <div className="space-y-5 lg:sticky lg:top-24">
          <div>
            <p className="mb-2 text-sm font-semibold text-navy">Front</p>
            <canvas
              ref={frontRef}
              role="img"
              aria-label="Preview of the front of your card"
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
              className={cn(
                "h-auto w-full rounded-2xl shadow-lg ring-1 ring-black/10",
                premium && userLogo && "cursor-grab active:cursor-grabbing"
              )}
              style={{
                aspectRatio: "1012 / 638",
                touchAction: premium && userLogo && moveMode ? "none" : "auto",
              }}
            />
          </div>
          <div>
            <p className="mb-2 text-sm font-semibold text-navy">Back</p>
            <canvas
              ref={backRef}
              role="img"
              aria-label="Preview of the back of your card"
              className="h-auto w-full rounded-2xl shadow-lg ring-1 ring-black/10"
              style={{ aspectRatio: "1012 / 638" }}
            />
          </div>
          <p className="text-xs leading-relaxed text-muted-foreground">
            The thin plain edge is on purpose. Our printer cannot print right to the edge of a card, so
            every design has a clean border built in. Colours on the printed card can look slightly
            different from your screen.
          </p>
        </div>
      </div>

      {/* The QR code is drawn here, out of sight, and copied onto the card */}
      <div className="hidden" aria-hidden="true">
        <QRCodeCanvas
          ref={qrRef}
          value={cardQrUrl(username)}
          size={512}
          level="H"
          includeMargin={false}
          fgColor="#182D3A"
          bgColor="#FFFFFF"
        />
      </div>
    </div>
  );
}