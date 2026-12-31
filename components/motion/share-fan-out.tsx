"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Check, Link2, MessageCircle, Share2 } from "lucide-react";
import { XIcon } from "@/components/profile/brand-icons";
import { buttonVariants } from "@/components/ui/button";
import { toast } from "@/components/ui/use-toast";
import { cn } from "@/lib/utils";
import { playPop, playSuccess, playSwoosh } from "@/lib/sound";

const EASE = [0.22, 1, 0.36, 1] as const;

type ShareFanOutProps = {
  /** Defaults to the current page URL at tap time. */
  url?: string;
  title?: string;
  text?: string;
  /** "icon" header (fans down-left), "full" wide CTA (fans up), "pill" SHARE pill (fans up in an arc, anchored left for narrow screens). */
  variant?: "icon" | "full" | "pill";
  label?: ReactNode;
  className?: string;
};

/**
 * Share button whose options fan out in a small arc: copy link, WhatsApp,
 * X, and the native share sheet where the browser supports it. Keeps the
 * previous behaviour (native share / copy fallback) as two of the options.
 */
export function ShareFanOut({
  url,
  title = "VibeLink",
  text,
  variant = "icon",
  label = "Share profile",
  className,
}: ShareFanOutProps) {
  const reduce = useReducedMotion();
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const canNativeShare = useSyncExternalStore(
    () => () => {},
    () => "share" in navigator,
    () => false,
  );

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onPointer = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [open]);

  const shareUrl = () => url ?? window.location.href;
  const shareText = () => text ?? title;

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(shareUrl());
      setCopied(true);
      playSuccess();
      toast({ title: "Link copied", description: "The profile link is on your clipboard." });
      window.setTimeout(() => {
        setOpen(false);
        setCopied(false);
      }, 900);
    } catch {
      toast({
        title: "Could not copy the link",
        description: "Copy it from your browser address bar instead.",
        variant: "destructive",
      });
      setOpen(false);
    }
  }

  function openExternal(href: string) {
    playSwoosh();
    window.open(href, "_blank", "noopener,noreferrer");
    setOpen(false);
  }

  async function nativeShare() {
    playSwoosh();
    try {
      await navigator.share({ title, text: shareText(), url: shareUrl() });
    } catch {
      // User dismissed the sheet, or it failed - nothing to report.
    }
    setOpen(false);
  }

  const options: {
    key: string;
    label: string;
    icon: ReactNode;
    circleClass: string;
    onSelect: () => void;
  }[] = [
    {
      key: "copy",
      label: copied ? "Copied" : "Copy link",
      icon: copied ? <Check className="size-5" /> : <Link2 className="size-5" />,
      circleClass: copied ? "bg-[#2A9D8F] text-white" : "bg-navy text-ivory",
      onSelect: copyLink,
    },
    {
      key: "whatsapp",
      label: "WhatsApp",
      icon: <MessageCircle className="size-5" />,
      circleClass: "bg-[#2A9D8F] text-white",
      onSelect: () =>
        openExternal(
          `https://wa.me/?text=${encodeURIComponent(`${shareText()} ${shareUrl()}`)}`,
        ),
    },
    {
      key: "x",
      label: "Post on X",
      icon: <XIcon className="size-4" />,
      circleClass: "bg-[#182D3A] text-white dark:bg-ivory dark:text-navy",
      onSelect: () =>
        openExternal(
          `https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText())}&url=${encodeURIComponent(shareUrl())}`,
        ),
    },
    ...(canNativeShare
      ? [
          {
            key: "native",
            label: "More",
            icon: <Share2 className="size-5" />,
            circleClass: "bg-[#C9A227] text-[#182D3A]",
            onSelect: nativeShare,
          },
        ]
      : []),
  ];

  const mid = (options.length - 1) / 2;

  return (
    <div ref={rootRef} className={cn("relative", variant === "full" && "w-full", className)}>
      {variant === "full" ? (
        <motion.button
          type="button"
          aria-expanded={open}
          aria-haspopup="true"
          aria-label="Share profile"
          onClick={() => {
            playPop();
            setOpen((v) => !v);
          }}
          whileTap={reduce ? undefined : { scale: 0.98 }}
          className={cn(buttonVariants({ size: "lg" }), "w-full")}
        >
          <motion.span
            aria-hidden="true"
            className="inline-flex"
            animate={reduce ? undefined : { rotate: open ? 45 : 0 }}
            transition={{ duration: 0.25, ease: EASE }}
          >
            <Share2 className="size-5" />
          </motion.span>
          {label}
        </motion.button>
      ) : variant === "pill" ? (
        <motion.button
          type="button"
          aria-expanded={open}
          aria-haspopup="true"
          aria-label="Share profile"
          onClick={() => {
            playPop();
            setOpen((v) => !v);
          }}
          whileTap={reduce ? undefined : { scale: 0.96 }}
          animate={reduce ? undefined : { scale: open ? 1.03 : 1 }}
          transition={{ type: "spring", stiffness: 420, damping: 24 }}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-navy px-6 text-sm font-bold uppercase tracking-[0.18em] text-ivory shadow-lg transition-colors hover:bg-[#21394a]"
        >
          <motion.span
            aria-hidden="true"
            className="inline-flex"
            animate={reduce ? undefined : { rotate: open ? 45 : 0 }}
            transition={{ duration: 0.25, ease: EASE }}
          >
            <Share2 className="size-5" />
          </motion.span>
          {label}
        </motion.button>
      ) : (
        <motion.button
          type="button"
          aria-expanded={open}
          aria-haspopup="true"
          aria-label="Share profile"
          onClick={() => {
            playPop();
            setOpen((v) => !v);
          }}
          whileTap={reduce ? undefined : { scale: 0.92 }}
          className="flex size-10 items-center justify-center rounded-xl text-navy-ink transition-colors hover:bg-muted"
        >
          <motion.span
            aria-hidden="true"
            className="inline-flex"
            animate={reduce ? undefined : { rotate: open ? 45 : 0 }}
            transition={{ duration: 0.25, ease: EASE }}
          >
            <Share2 className="size-5" />
          </motion.span>
        </motion.button>
      )}

      <AnimatePresence>
        {open && (
          <div
            role="group"
            aria-label="Share options"
            className={cn(
              "absolute z-50 flex gap-2",
              variant === "full"
                ? "bottom-[calc(100%+10px)] left-1/2 -translate-x-1/2"
                : variant === "pill"
                  ? "bottom-[calc(100%+12px)] left-0"
                  : "right-0 top-[calc(100%+8px)] flex-row-reverse",
            )}
          >
            {options.map((option, i) => (
              <motion.button
                key={option.key}
                type="button"
                aria-label={option.label}
                onClick={option.onSelect}
                initial={
                  reduce
                    ? false
                    : {
                        opacity: 0,
                        scale: 0.5,
                        // Start gathered at the trigger, then fan into the arc.
                        x: variant === "icon" ? i * 34 : (mid - i) * 34,
                        y: variant === "icon" ? -18 : 30,
                      }
                }
                animate={{
                  opacity: 1,
                  scale: 1,
                  x: 0,
                  // Gentle arc: edge options sit a little lower/higher.
                  // Arc: middle option highest, edges lower (fan up) / mirrored for icon.
                  y: reduce
                    ? 0
                    : variant === "icon"
                      ? Math.abs(i - mid) * -5
                      : (Math.abs(i - mid) - mid) * (variant === "pill" ? 13 : 7),
                }}
                exit={
                  reduce
                    ? undefined
                    : {
                        opacity: 0,
                        scale: 0.5,
                        x: variant === "icon" ? i * 34 : (mid - i) * 34,
                        y: variant === "icon" ? -18 : 30,
                        transition: { duration: 0.15 },
                      }
                }
                transition={{
                  type: "spring",
                  stiffness: 460,
                  damping: 24,
                  delay: reduce ? 0 : i * 0.055,
                }}
                whileTap={reduce ? undefined : { scale: 0.9 }}
                className="flex w-14 flex-col items-center gap-1.5 rounded-2xl px-1 py-2 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <span
                  className={cn(
                    "flex size-11 items-center justify-center rounded-full shadow-lg ring-1 ring-black/5 transition-colors",
                    option.circleClass,
                  )}
                >
                  {option.icon}
                </span>
                <span title={option.label} className="whitespace-nowrap rounded-full bg-navy/85 px-2 py-0.5 text-[11px] font-semibold leading-tight text-ivory backdrop-blur-sm">
                  {option.label}
                </span>
              </motion.button>
            ))}
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
