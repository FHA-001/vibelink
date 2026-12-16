"use client";

import { useEffect, useRef, useState } from "react";
import { Download, Loader2, Save } from "lucide-react";
import { QRCodeCanvas } from "qrcode.react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "@/components/ui/use-toast";
import { cn } from "@/lib/utils";
import {
  ACCENTS,
  ACCENT_KEYS,
  FONT_KEYS,
  LAYOUTS,
  LAYOUT_LABELS,
  TEXT_LIMITS,
  THEMES,
  THEME_LABELS,
  cardQrUrl,
  saveMyCardDesign,
  type CardAccent,
  type CardDesign,
  type CardFontKey,
  type CardLayout,
  type CardTheme,
} from "@/lib/card-design";
import { renderCard } from "@/lib/card-render";
import { CARD_FONTS, ensureCardFont } from "./card-fonts";

type Props = {
  username: string;
  initial: CardDesign;
  // Only the admin can download the print files for now
  isAdmin: boolean;
};

let logoPromise: Promise<HTMLImageElement | null> | null = null;

function loadLogo(): Promise<HTMLImageElement | null> {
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

export function CardDesigner({ username, initial, isAdmin }: Props) {
  const [design, setDesign] = useState<CardDesign>(initial);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);

  const frontRef = useRef<HTMLCanvasElement>(null);
  const backRef = useRef<HTMLCanvasElement>(null);
  const qrRef = useRef<HTMLCanvasElement>(null);

  const update = <K extends keyof CardDesign>(key: K, value: CardDesign[K]) => {
    setDesign((prev) => ({ ...prev, [key]: value }));
    setDirty(true);
  };

  // Draw both sides whenever a choice changes
  useEffect(() => {
    let cancelled = false;

    (async () => {
      const font = CARD_FONTS[design.font];
      await ensureCardFont(font);
      const logo = await loadLogo();
      if (cancelled) return;

      const options = {
        design,
        username,
        font,
        assets: { logo, qr: qrRef.current },
      };
      if (frontRef.current) renderCard(frontRef.current, "front", options);
      if (backRef.current) renderCard(backRef.current, "back", options);
    })();

    return () => {
      cancelled = true;
    };
  }, [design, username]);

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

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:items-start">
      {/* Controls */}
      <div className="space-y-7 rounded-3xl border border-border bg-card p-5 shadow-md sm:p-7">
        <section aria-labelledby="look-heading" className="space-y-5">
          <h2 id="look-heading" className="font-heading text-lg font-semibold">
            Look
          </h2>

          <div className="space-y-2">
            <Label>Theme</Label>
            <div className="flex flex-wrap gap-2">
              {THEMES.map((theme: CardTheme) => (
                <Choice
                  key={theme}
                  selected={design.theme === theme}
                  onClick={() => update("theme", theme)}
                >
                  {THEME_LABELS[theme]}
                </Choice>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <Label>Layout</Label>
            <div className="flex flex-wrap gap-2">
              {LAYOUTS.map((layout: CardLayout) => (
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
              {FONT_KEYS.map((key: CardFontKey) => (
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

          <div className="space-y-2">
            <Label>Accent colour</Label>
            <div className="flex flex-wrap gap-3">
              {ACCENT_KEYS.map((key: CardAccent) => (
                <button
                  key={key}
                  type="button"
                  aria-label={ACCENTS[key].label}
                  aria-pressed={design.accent === key}
                  onClick={() => update("accent", key)}
                  style={{ backgroundColor: ACCENTS[key].hex }}
                  className={cn(
                    "size-9 rounded-full border-2 transition-shadow",
                    design.accent === key
                      ? "border-navy ring-2 ring-primary/40"
                      : "border-transparent"
                  )}
                />
              ))}
            </div>
          </div>
        </section>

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

        <div className="space-y-3">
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
        </div>
      </div>

      {/* Live preview */}
      <div className="space-y-5 lg:sticky lg:top-24">
        <div>
          <p className="mb-2 text-sm font-semibold text-navy">Front</p>
          <canvas
            ref={frontRef}
            role="img"
            aria-label="Preview of the front of your card"
            className="h-auto w-full rounded-2xl shadow-lg ring-1 ring-black/10"
            style={{ aspectRatio: "1012 / 638" }}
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