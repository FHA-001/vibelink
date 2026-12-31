"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CreditCard } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { OrderButton } from "@/components/motion/order-button";
import { Skeleton } from "@/components/ui/skeleton";
import { getMyCardDesign, TIER_LABELS, type CardDesign } from "@/lib/card-design";
import { CARD_PRICES, formatNaira } from "@/lib/card-pricing";

// A slim shortcut on My Card: design or edit the physical card without hunting through menus
export function MyCardSection() {
  // undefined = still loading, null = no saved design yet
  const [design, setDesign] = useState<CardDesign | null | undefined>(undefined);

  useEffect(() => {
    let cancelled = false;
    getMyCardDesign()
      .then((saved) => {
        if (!cancelled) setDesign(saved);
      })
      .catch(() => {
        if (!cancelled) setDesign(null);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (design === undefined) {
    return <Skeleton className="mt-4 h-28 w-full rounded-2xl" />;
  }

  return (
    <section
      aria-labelledby="my-nfc-card-heading"
      className="mt-4 rounded-2xl border border-border bg-card p-4 shadow-sm"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex size-9 items-center justify-center rounded-xl bg-primary/12 text-gold">
            <CreditCard className="size-4" aria-hidden="true" />
          </span>
          <h2 id="my-nfc-card-heading" className="font-heading text-base font-semibold text-navy-ink">
            My NFC card
          </h2>
        </div>
        <span className="rounded-full bg-primary/15 px-2.5 py-1 text-xs font-semibold text-gold">
          Order yours
        </span>
      </div>

      {design ? (
        <div className="mt-3 flex items-center gap-3 text-sm text-muted-foreground">
          <span className="flex shrink-0 items-center" aria-hidden="true">
            <span
              className="size-6 rounded-full border border-border"
              style={{ backgroundColor: design.bgColor }}
            />
            <span
              className="-ml-2 size-6 rounded-full border border-border"
              style={{ backgroundColor: design.accent }}
            />
          </span>
          <p>
            <span className="font-semibold text-navy-ink">{TIER_LABELS[design.tier]}</span> design saved,{" "}
            {formatNaira(CARD_PRICES[design.tier])} per card.
          </p>
        </div>
      ) : (
        <p className="mt-3 text-sm text-muted-foreground">
          Design your own tap and scan card. It is free to design and takes about two minutes.
        </p>
      )}

      <div className="mt-4 grid grid-cols-2 gap-3">
        <Link href="/cards/design" className={buttonVariants({ size: "lg" })}>
          {design ? "Edit design" : "Design your card"}
        </Link>
        <OrderButton href="/checkout" label="Order card" clickedLabel="Opening checkout" />
      </div>
    </section>
  );
}