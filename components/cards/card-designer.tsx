"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Download, ImagePlus, Loader2, Minus, Plus, Save, ShoppingBag, Trash2 } from "lucide-react";
import { QRCodeCanvas } from "qrcode.react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "@/components/ui/use-toast";
import { Tilt } from "@/components/motion/tilt";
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
  TEXT_SCALE_MAX,
  TEXT_SCALE_MIN,
  TEXT_SWATCHES,
  TIER_LABELS,
  contrastRatio,
  cardQrUrl,
  coerceToTier,
  normalizeHex,
  saveMyCardDesign,
  type CardDesign,
  type CardFontKey,
  type CardLayout,
  type CardTier,
} from "@/lib/card-design";
import { clearCardDraft, saveCardDraft } from "@/lib/card-draft";
import { addToCart, cartDesignCount } from "@/lib/order-cart";
import {
  frontFieldAutoColors,
  frontFieldBackgrounds,
  renderCard,
  userLogoRect,
  type FrontTextField,
  type LogoSource,
} from "@/lib/card-render";
import { CARD_FONTS, ensureCardFont } from "./card-fonts";
import { decodeImage, downloadCardCanvas, loadBrandLogo, logoToCanvas } from "./cards-assets";

type Side = "front" | "back";
type LogoPlacement = "front" | "both" | "back";

type Props = {
  username: string;
  initial: CardDesign;
  // Only the admin can download the print files for now
  isAdmin: boolean;
  // Visitors who are not signed in can design, and sign in only when they save
  loggedIn: boolean;
  // True when a design made before signing in was brought back
  restoredDraft?: boolean;
  // Admin prepared cards: save through this instead of the member's own design
  onSaveDesign?: (design: CardDesign) => Promise<{ success: boolean; error?: string }>;
  onSaved?: () => void;
  saveLabel?: string;
  // Hides the member-facing price block (used on the admin prepared card page)
  hidePricing?: boolean;
};

const TIER_SUMMARY: Record<CardTier, string[]> = {
  essential: [
    "3 layouts and 4 fonts",
    "Light or dark card, 6 accent colours",
    "Your name, title and QR code",
  ],
  premium: [
    "Your logo on the front, the back or both",
    "30 layouts and 10 fonts",
    "Any colour for the whole card",
  ],
};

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
    // 640px keeps the logo crisp even at its largest size on the card (506px
    // wide); the smaller sizes are only fallbacks for very detailed pictures
    for (const max of [640, 500, 360, 260]) {
      const scale = Math.min(1, max / Math.max(decoded.width, decoded.height));
      const w = Math.max(1, Math.round(decoded.width * scale));
      const h = Math.max(1, Math.round(decoded.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("We could not process that image.");
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(decoded.source, 0, 0, w, h);
      const data = canvas.toDataURL("image/png");
      if (data.length <= LOGO_MAX_CHARS) return data;
    }
    throw new Error("That image is too detailed. Try a simpler logo or a smaller file.");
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
          ? "border-primary bg-primary/15 text-navy-ink"
          : "border-border text-muted-foreground hover:text-navy-ink"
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

// Colour for one front text line. Auto (null) keeps the readable colour the
// card picks from its background; choosing a swatch or any colour overrides
// it for that line only. A hard-to-read choice warns but is never blocked.
function TextColourPicker({
  label,
  value,
  autoColor,
  background,
  minContrast,
  onChange,
}: {
  label: string;
  value: string | null;
  autoColor: string;
  background: string;
  minContrast: number;
  onChange: (hex: string | null) => void;
}) {
  const [text, setText] = useState(value ?? "");
  const [seenValue, setSeenValue] = useState(value);
  if (value !== seenValue) {
    setSeenValue(value);
    setText(value ?? "");
  }

  const hardToRead = value !== null && contrastRatio(value, background) < minContrast;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-3">
        <Label>{label}</Label>
        <button
          type="button"
          aria-pressed={value === null}
          onClick={() => onChange(null)}
          className={cn(
            "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
            value === null
              ? "border-primary bg-primary/15 text-navy-ink"
              : "border-border text-muted-foreground hover:text-navy-ink"
          )}
        >
          Auto
        </button>
      </div>
      <div className="flex flex-wrap gap-2">
        {TEXT_SWATCHES.map((hex) => {
          const selected = value !== null && hex.toUpperCase() === value.toUpperCase();
          return (
            <button
              key={hex}
              type="button"
              aria-label={`${label} ${hex}`}
              aria-pressed={selected}
              onClick={() => onChange(hex)}
              style={{ backgroundColor: hex }}
              className={cn(
                "size-8 rounded-full border-2 transition-shadow",
                selected
                  ? "border-navy ring-2 ring-primary/40"
                  : "border-border"
              )}
            />
          );
        })}
      </div>
      <div className="flex items-center gap-2">
        <input
          type="color"
          aria-label={`${label}, pick any colour`}
          value={(value ?? normalizeHex(autoColor) ?? "#182D3A").toLowerCase()}
          onChange={(e) => {
            const hex = normalizeHex(e.target.value);
            if (hex) onChange(hex);
          }}
          className="h-10 w-12 cursor-pointer rounded-lg border border-input bg-card p-1"
        />
        <Input
          value={text}
          maxLength={7}
          placeholder="Auto"
          aria-label={`${label} as a hex code`}
          onChange={(e) => {
            setText(e.target.value);
            const hex = normalizeHex(e.target.value);
            if (hex) onChange(hex);
          }}
          className="w-32"
        />
        {value === null && (
          <span className="text-xs text-muted-foreground">Using the automatic colour</span>
        )}
      </div>
      {hardToRead && (
        <p role="status" className="rounded-xl bg-amber-500/15 p-3 text-xs leading-relaxed text-foreground">
          This colour may be hard to read on your card. You can keep it, or pick a
          colour that stands out more, or go back to Auto.
        </p>
      )}
    </div>
  );
}

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
const clampScale = (value: number) => Math.min(0.5, Math.max(0.05, Number(value.toFixed(3))));

export function CardDesigner({
  username,
  initial,
  isAdmin,
  loggedIn,
  restoredDraft = false,
  onSaveDesign,
  onSaved,
  saveLabel,
  hidePricing = false,
}: Props) {
  const router = useRouter();
  const [design, setDesign] = useState<CardDesign>(initial);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(restoredDraft);
  const [userLogo, setUserLogo] = useState<LogoSource | null>(null);
  const [uploading, setUploading] = useState(false);
  // Different designs already added to this order (multi-design cart).
  // Admin prepared-card mode and hidePricing never show the order button.
  const showAddToOrder = !onSaveDesign && !hidePricing;
  // Read the cart after hydration (server snapshot is 0), then keep the
  // count in state as designs are added from this page.
  const storedCartCount = useSyncExternalStore(
    () => () => {},
    () => (showAddToOrder ? cartDesignCount() : 0),
    () => 0,
  );
  const [addedCartCount, setAddedCartCount] = useState<number | null>(null);
  const cartCount = addedCartCount ?? storedCartCount;
  // On a phone only one side of the card shows at a time, so the preview stays small
  const [side, setSide] = useState<Side>("front");

  const frontRef = useRef<HTMLCanvasElement>(null);
  const backRef = useRef<HTMLCanvasElement>(null);
  const qrRef = useRef<HTMLCanvasElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const frontWrapRef = useRef<HTMLDivElement>(null);
  const backWrapRef = useRef<HTMLDivElement>(null);
  const premiumBackup = useRef<CardDesign | null>(null);
  const dragRef = useRef<{ dx: number; dy: number; side: Side } | null>(null);

  const premium = design.tier === "premium";

  // Where the logo shows: the front only, the back only, or both
  const placement: LogoPlacement = design.backLogoShow
    ? design.frontLogoShow
      ? "both"
      : "back"
    : "front";

  const update = <K extends keyof CardDesign>(key: K, value: CardDesign[K]) => {
    setDesign((prev) => ({ ...prev, [key]: value }));
    setDirty(true);
  };

  // Tell the person when a design they made before signing in has come back
  useEffect(() => {
    if (restoredDraft) {
      toast({
        title: "Your design is back",
        description: "We kept the design you made before signing in. Press Save to keep it.",
      });
    }
  }, [restoredDraft]);

  // Keep the design of a visitor who is not signed in, so it is still here after they sign in.
  // Only after they change something, so a plain visit never replaces a saved design.
  useEffect(() => {
    if (loggedIn || !dirty) return;
    const timer = setTimeout(() => saveCardDraft(design), 400);
    return () => clearTimeout(timer);
  }, [design, dirty, loggedIn]);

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
      const compactFont = CARD_FONTS.compact;
      await Promise.all([ensureCardFont(font), ensureCardFont(compactFont)]);
      const logo = await loadBrandLogo();
      if (cancelled) return;

      const options = {
        design,
        username,
        font,
        compactFont,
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
              textScale: design.textScale,
              nameColor: design.nameColor,
              titleColor: design.titleColor,
              companyColor: design.companyColor,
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
      setSide(design.frontLogoShow ? "front" : "back");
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

  const removeLogo = () => {
    // Without a logo there is nothing to show on either side
    setDesign((prev) => ({ ...prev, logoData: null, frontLogoShow: true, backLogoShow: false }));
    setDirty(true);
  };

  const setLogoPlacement = (mode: LogoPlacement) => {
    setDesign((prev) => ({
      ...prev,
      frontLogoShow: mode !== "back",
      backLogoShow: mode !== "front",
    }));
    setDirty(true);
    // Show the side where the logo just appeared, so the person sees where it landed
    if (mode === "front") setSide("front");
    else if (mode === "back") setSide("back");
    else setSide(design.backLogoShow ? "front" : "back");
  };

  // Keeps the logo inside the printable area after it moves or changes size
  const settleLogo = (next: CardDesign, which: Side): CardDesign => {
    const rect = userLogoRect(next, userLogo, which);
    if (!rect) return next;
    const cx = (rect.x + rect.w / 2) / CARD_WIDTH;
    const cy = (rect.y + rect.h / 2) / CARD_HEIGHT;
    return which === "front"
      ? { ...next, logoX: cx, logoY: cy }
      : { ...next, backLogoX: cx, backLogoY: cy };
  };

  const resizeLogo = (delta: number, which: Side) => {
    setDesign((prev) =>
      which === "front"
        ? settleLogo({ ...prev, logoScale: clampScale(prev.logoScale + delta) }, "front")
        : settleLogo({ ...prev, backLogoScale: clampScale(prev.backLogoScale + delta) }, "back")
    );
    setDirty(true);
  };

  const nudgeLogo = (dx: number, dy: number, which: Side) => {
    setDesign((prev) =>
      which === "front"
        ? settleLogo(
            { ...prev, logoX: clamp01(prev.logoX + dx), logoY: clamp01(prev.logoY + dy) },
            "front"
          )
        : settleLogo(
            {
              ...prev,
              backLogoX: clamp01(prev.backLogoX + dx),
              backLogoY: clamp01(prev.backLogoY + dy),
            },
            "back"
          )
    );
    setDirty(true);
  };

  const pointToCard = (which: Side, clientX: number, clientY: number) => {
    const el = (which === "front" ? frontWrapRef : backWrapRef).current;
    if (!el) return null;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return null;
    return {
      x: ((clientX - r.left) / r.width) * CARD_WIDTH,
      y: ((clientY - r.top) / r.height) * CARD_HEIGHT,
    };
  };

  // Drag and keyboard handlers for the logo on one side of the card
  const logoHandlers = (which: Side) => ({
    onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => {
      const rect = userLogoRect(design, userLogo, which);
      const p = pointToCard(which, e.clientX, e.clientY);
      if (!rect || !p) return;

      dragRef.current = {
        dx: p.x - (rect.x + rect.w / 2),
        dy: p.y - (rect.y + rect.h / 2),
        side: which,
      };
      e.currentTarget.setPointerCapture(e.pointerId);
      e.preventDefault();
    },
    onPointerMove: (e: React.PointerEvent<HTMLDivElement>) => {
      const drag = dragRef.current;
      if (!drag || drag.side !== which) return;
      const p = pointToCard(which, e.clientX, e.clientY);
      if (!p) return;

      const x = clamp01((p.x - drag.dx) / CARD_WIDTH);
      const y = clamp01((p.y - drag.dy) / CARD_HEIGHT);
      setDesign((prev) =>
        which === "front"
          ? settleLogo({ ...prev, logoX: x, logoY: y }, "front")
          : settleLogo({ ...prev, backLogoX: x, backLogoY: y }, "back")
      );
      setDirty(true);
    },
    onPointerUp: (e: React.PointerEvent<HTMLDivElement>) => {
      dragRef.current = null;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Nothing to release
      }
    },
    onKeyDown: (e: React.KeyboardEvent<HTMLDivElement>) => {
      const step = 0.01;
      if (e.key === "ArrowLeft") nudgeLogo(-step, 0, which);
      else if (e.key === "ArrowRight") nudgeLogo(step, 0, which);
      else if (e.key === "ArrowUp") nudgeLogo(0, -step, which);
      else if (e.key === "ArrowDown") nudgeLogo(0, step, which);
      else return;
      e.preventDefault();
    },
  });

  // Add this design to the order without leaving the designer, so the
  // customer can design another card and check out with all of them
  // together for one delivery fee.
  const handleAddToOrder = () => {
    if (!design.displayName.trim()) {
      toast({
        title: "Add the name for your card",
        description: "The name is the main line on the front.",
        variant: "destructive",
      });
      return;
    }
    const result = addToCart(design);
    setAddedCartCount(cartDesignCount(result.lines));
    if (!result.ok) {
      toast({
        title: "Could not add this design",
        description: result.error,
        variant: "destructive",
      });
      return;
    }
    toast({
      title: result.merged ? "Quantity updated in your order" : "Added to your order",
      description:
        "Design another card and add it too, or go to checkout. All your designs are delivered together for one delivery fee.",
    });
  };

  const handleSave = async () => {
    // Not signed in: keep the design in this browser and send the visitor to sign in.
    // They come back to this page and the design is still here.
    if (!loggedIn) {
      saveCardDraft(design);
      router.push(`/signin?redirect=${encodeURIComponent("/cards/design")}`);
      return;
    }

    if (!design.displayName.trim()) {
      toast({
        title: "Add the name for your card",
        description: "The name is the main line on the front.",
        variant: "destructive",
      });
      return;
    }

    setSaving(true);

    // Prepared card: the admin page decides where the design is stored
    if (onSaveDesign) {
      const result = await onSaveDesign(design);
      setSaving(false);
      if (result.success) {
        setDirty(false);
        onSaved?.();
        toast({
          title: "Prepared card saved",
          description: "It is in your prepared cards list, ready to print.",
        });
      } else {
        toast({
          title: "Could not save the design",
          description: result.error || "Please try again.",
          variant: "destructive",
        });
      }
      return;
    }

    const result = await saveMyCardDesign(design);
    setSaving(false);

    if (result.success) {
      clearCardDraft();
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

  // Where the invisible drag area sits on top of each card preview
  const boxFor = (which: Side) => {
    if (!premium || !userLogo) return null;
    const rect = userLogoRect(design, userLogo, which);
    if (!rect) return null;
    return {
      cx: ((rect.x + rect.w / 2) / CARD_WIDTH) * 100,
      cy: ((rect.y + rect.h / 2) / CARD_HEIGHT) * 100,
      w: (rect.w / CARD_WIDTH) * 100,
      h: (rect.h / CARD_HEIGHT) * 100,
    };
  };
  const frontBox = boxFor("front");
  const backBox = boxFor("back");

  // The drag area and the size buttons for the logo on one side
  const renderLogoControls = (which: Side, box: NonNullable<ReturnType<typeof boxFor>>) => (
    <>
      {/* Touch and drag here to move the logo. Touching anywhere else still scrolls the page. */}
      <div
        role="button"
        tabIndex={0}
        aria-label={`Your logo on the ${which} of the card. Drag it to move it, or use the arrow keys.`}
        {...logoHandlers(which)}
        className="absolute cursor-grab rounded-md outline-none focus-visible:ring-2 focus-visible:ring-primary/70 active:cursor-grabbing"
        style={{
          left: `${box.cx}%`,
          top: `${box.cy}%`,
          width: `${box.w}%`,
          height: `${box.h}%`,
          minWidth: 44,
          minHeight: 44,
          transform: "translate(-50%, -50%)",
          touchAction: "none",
        }}
      />
      <div className="absolute bottom-2 left-2 flex gap-1.5">
        <button
          type="button"
          aria-label={`Make the ${which} logo smaller`}
          onClick={() => resizeLogo(-0.02, which)}
          className="flex size-9 items-center justify-center rounded-full bg-black/65 text-white shadow-md active:scale-95"
        >
          <Minus className="size-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label={`Make the ${which} logo bigger`}
          onClick={() => resizeLogo(0.02, which)}
          className="flex size-9 items-center justify-center rounded-full bg-black/65 text-white shadow-md active:scale-95"
        >
          <Plus className="size-4" aria-hidden="true" />
        </button>
      </div>
    </>
  );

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
                <span className="mt-1 block font-heading text-2xl font-semibold text-navy-ink">
                  {formatNaira(CARD_PRICES[tier])}
                  <span className="ml-2 text-sm font-normal text-muted-foreground">per card</span>
                </span>
                <span className="mt-3 block space-y-1 text-sm text-muted-foreground">
                  {tier === "premium" && (
                    <span className="block font-medium text-foreground">Everything in Essential, plus:</span>
                  )}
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

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:items-start lg:gap-8">
        {/* Live preview. On a phone it stays at the top while you scroll the choices below. */}
        <div className="sticky top-[4.25rem] z-30 -mx-4 bg-background/95 px-4 pb-2 pt-2 backdrop-blur sm:-mx-6 sm:px-6 lg:top-24 lg:col-start-2 lg:row-start-1 lg:mx-0 lg:bg-transparent lg:p-0 lg:backdrop-blur-none">
          <div className="mb-2 flex gap-2 lg:hidden" role="group" aria-label="Which side of the card to show">
            <Choice selected={side === "front"} onClick={() => setSide("front")}>
              Front
            </Choice>
            <Choice selected={side === "back"} onClick={() => setSide("back")}>
              Back
            </Choice>
          </div>

          <div className={cn(side === "front" ? "block" : "hidden", "lg:block")}>
            <p className="mb-2 hidden text-sm font-semibold text-navy-ink lg:block">Front</p>
            <Tilt maxDeg={4}>
            <div ref={frontWrapRef} className="relative">
              <canvas
                ref={frontRef}
                role="img"
                aria-label="Preview of the front of your card"
                className="h-auto w-full rounded-2xl shadow-lg ring-1 ring-black/10"
                style={{ aspectRatio: "1012 / 638" }}
              />
              {frontBox && renderLogoControls("front", frontBox)}
            </div>
            </Tilt>
            {frontBox && (
              <p className="mt-2 text-xs text-muted-foreground">
                Drag your logo on the card to place it. Use the minus and plus buttons to resize it.
              </p>
            )}
          </div>

          <div className={cn(side === "back" ? "block" : "hidden", "lg:mt-5 lg:block")}>
            <p className="mb-2 hidden text-sm font-semibold text-navy-ink lg:block">Back</p>
            <Tilt maxDeg={4}>
            <div ref={backWrapRef} className="relative">
              <canvas
                ref={backRef}
                role="img"
                aria-label="Preview of the back of your card"
                className="h-auto w-full rounded-2xl shadow-lg ring-1 ring-black/10"
                style={{ aspectRatio: "1012 / 638" }}
              />
              {backBox && renderLogoControls("back", backBox)}
            </div>
            </Tilt>
            {backBox && (
              <p className="mt-2 text-xs text-muted-foreground">
                Drag your logo to place it on the back. Use the minus and plus buttons to resize it.
              </p>
            )}
          </div>
        </div>

        {/* Controls */}
        <div className="space-y-7 rounded-3xl border border-border bg-card p-5 shadow-md sm:p-7 lg:col-start-1 lg:row-start-1">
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
                  Want your own logo, 30 layouts, 10 fonts and any colour for the whole card? Choose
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
                  <Button type="button" variant="outline" onClick={removeLogo}>
                    <Trash2 aria-hidden="true" />
                    Remove
                  </Button>
                )}
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">
                PNG, JPEG or WebP, up to 5 MB. A logo with a transparent background looks best. Only
                upload a logo you have the right to use.
              </p>

              {design.logoData && (
                <>
                  <div className="space-y-2">
                    <Label>Where should your logo show?</Label>
                    <div
                      className="flex flex-wrap gap-2"
                      role="group"
                      aria-label="Where your logo shows on the card"
                    >
                      <Choice
                        selected={placement === "front"}
                        onClick={() => setLogoPlacement("front")}
                      >
                        Front only
                      </Choice>
                      <Choice
                        selected={placement === "both"}
                        onClick={() => setLogoPlacement("both")}
                      >
                        Front and back
                      </Choice>
                      <Choice
                        selected={placement === "back"}
                        onClick={() => setLogoPlacement("back")}
                      >
                        Back only
                      </Choice>
                    </div>
                  </div>
                  <p className="rounded-xl bg-primary/10 p-3 text-xs leading-relaxed text-foreground">
                    Drag the logo directly on the card preview at the top of the page. Use the minus and
                    plus buttons on the card to resize it. The front and the back each keep their own
                    place and size. Check that it does not cover your name or the QR code.
                  </p>
                </>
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

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-3">
                <Label htmlFor="card-text-size">Text size</Label>
                <span className="text-sm text-muted-foreground">
                  {Math.round(design.textScale * 100)}%
                </span>
              </div>
              <input
                id="card-text-size"
                type="range"
                min={TEXT_SCALE_MIN}
                max={TEXT_SCALE_MAX}
                step={0.05}
                value={design.textScale}
                aria-label="Text size for your name, title and company"
                onChange={(e) => update("textScale", Number(e.target.value))}
                className="w-full accent-primary"
              />
              <div className="flex justify-between text-xs text-muted-foreground" aria-hidden="true">
                <span>Smaller</span>
                <span>Bigger</span>
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Makes your name, title and company bigger or smaller on the front of the card.
              </p>
            </div>

            <div className="space-y-5">
              <div>
                <p className="text-sm font-medium">Text colours</p>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  Give each line its own colour, or leave it on Auto and the card
                  picks a colour that stays easy to read.
                </p>
              </div>
              {(
                [
                  ["name", "Name colour", design.nameColor, "nameColor", 3],
                  ["title", "Title colour", design.titleColor, "titleColor", 4.5],
                  ["company", "Company colour", design.companyColor, "companyColor", 4.5],
                ] as const
              ).map(([field, label, value, key, minContrast]) => (
                <TextColourPicker
                  key={field}
                  label={label}
                  value={value}
                  autoColor={frontFieldAutoColors(design)[field as FrontTextField]}
                  background={frontFieldBackgrounds(design)[field as FrontTextField]}
                  minContrast={minContrast}
                  onChange={(hex) => update(key, hex)}
                />
              ))}
            </div>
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
                Your card: <span className="font-semibold text-navy-ink">{TIER_LABELS[design.tier]}</span>
              </p>
              {!hidePricing && (
                <p className="font-heading text-2xl font-semibold text-navy-ink">
                  {formatNaira(CARD_PRICES[design.tier])}
                  <span className="ml-2 text-sm font-normal text-muted-foreground">per card</span>
                </p>
              )}
            </div>
            {!hidePricing && (
              <p className="text-xs leading-relaxed text-muted-foreground">
                Orders are open now. Delivery in Abuja (FCT) is charged separately at checkout, and
                saving your design does not charge you anything.
              </p>
            )}

            {!loggedIn && (
              <p className="rounded-xl bg-primary/10 p-3 text-xs leading-relaxed text-foreground">
                The QR code here is a sample. When you press Save, you will sign in or create a free
                account, and your design will be waiting for you when you come back.
              </p>
            )}

            <Button type="button" size="lg" className="w-full" onClick={handleSave} disabled={saving}>
              {saving ? (
                <Loader2 className="animate-spin" aria-hidden="true" />
              ) : (
                <Save aria-hidden="true" />
              )}
              {saveLabel ?? (dirty ? "Save my design" : "Save design")}
            </Button>

            {showAddToOrder && (
              <div className="space-y-3">
                <Button
                  type="button"
                  size="lg"
                  variant="outline"
                  className="w-full"
                  onClick={handleAddToOrder}
                >
                  <ShoppingBag aria-hidden="true" />
                  Add this design to my order
                </Button>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Ordering more than one design? Add this one, design the next
                  card, add that too, then check out once. One delivery fee
                  covers the whole order.
                </p>
                {cartCount > 0 && (
                  <Link
                    href="/checkout"
                    className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary/10 px-4 text-sm font-semibold text-navy-ink transition-colors hover:bg-primary/20"
                  >
                    Go to checkout
                    <span
                      aria-label={`${cartCount} ${cartCount === 1 ? "design" : "designs"} in your order`}
                      className="flex min-w-6 items-center justify-center rounded-full bg-primary px-1.5 py-0.5 text-xs font-bold text-primary-foreground"
                    >
                      {cartCount}
                    </span>
                    <span className="font-normal text-muted-foreground">
                      {cartCount === 1 ? "design" : "designs"} in your order
                    </span>
                  </Link>
                )}
              </div>
            )}

            {isAdmin && (
              <div className="grid grid-cols-2 gap-3">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => downloadCardCanvas(frontRef.current, `vibelink-card-${username}-front.png`)}
                >
                  <Download aria-hidden="true" />
                  Front PNG
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => downloadCardCanvas(backRef.current, `vibelink-card-${username}-back.png`)}
                >
                  <Download aria-hidden="true" />
                  Back PNG
                </Button>
              </div>
            )}
          </section>
        </div>
      </div>

      <p className="text-xs leading-relaxed text-muted-foreground">
        The thin plain edge is on purpose. Our printer cannot print right to the edge of a card, so
        every design has a clean border built in. Colours on the printed card can look slightly
        different from your screen.
      </p>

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