"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Navigation } from "@/components/navigation";
import { Footer } from "@/components/footer";
import { BottomNav } from "@/components/bottom-nav";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/use-toast";
import { PaymentPanel, authToken } from "@/components/orders/payment-panel";
import { CheckoutSteps, OrderSuccessMark } from "@/components/orders/checkout-steps";
import { PageIn } from "@/components/motion";
import { Minus, Plus } from "lucide-react";
import { ConfirmButton } from "@/components/motion/confirm-button";
import { ConfettiLite } from "@/components/motion/confetti-lite";
import { captureReferralCode } from "@/lib/referral";
import { getCurrentUser, getUserProfile } from "@/lib/auth";
import { getMyCardDesign, TIER_LABELS, type CardDesign } from "@/lib/card-design";
import { CARD_PRICES, formatNaira } from "@/lib/card-pricing";
import { createClient } from "@/lib/supabase";
import {
  DELIVERY_AREA_LABEL,
  DELIVERY_FEE_NGN,
  SINGLE_TIER_MAX_CARDS,
  TEAM_MIN_CARDS,
  priceOrder,
  type CardTier,
} from "@/lib/partner-orders";

type TeamMember = { displayName: string; title: string; company: string; username: string };
type PlacedOrder = { id: string; reference: string; total_ngn: number };

const TIER_LABEL: Record<CardTier, string> = {
  essential: "Essential",
  premium: "Premium",
  team: "Team / company",
};

export default function CheckoutPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [design, setDesign] = useState<CardDesign | null>(null);
  const [tier, setTier] = useState<CardTier>("essential");
  const [quantity, setQuantity] = useState(1);
  // Free-typing text for the quantity box; clamped to `quantity` on blur
  // so clearing the box or typing 2, 3 never snaps back mid-keystroke.
  const [quantityText, setQuantityText] = useState("1");
  const [quantityHint, setQuantityHint] = useState("");
  const [members, setMembers] = useState<TeamMember[]>(
    Array.from({ length: TEAM_MIN_CARDS }, () => ({
      displayName: "", title: "", company: "", username: "",
    })),
  );
  const [contactName, setContactName] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [note, setNote] = useState("");
  const [referralCode, setReferralCode] = useState("");
  const [discountPercent, setDiscountPercent] = useState(0);
  const [codeState, setCodeState] = useState<"idle" | "valid" | "invalid">("idle");
  const [busy, setBusy] = useState(false);
  const [placed, setPlaced] = useState<PlacedOrder | null>(null);
  const [justPlaced, setJustPlaced] = useState(false);

  useEffect(() => {
    (async () => {
      const user = await getCurrentUser();
      if (!user) {
        router.push("/signin?next=/checkout");
        return;
      }
      const [saved, profile] = await Promise.all([
        getMyCardDesign(),
        getUserProfile(user.id),
      ]);
      setDesign(saved);
      if (saved) setTier(saved.tier);
      setContactName(profile?.full_name ?? saved?.displayName ?? "");
      setContactEmail(user.email ?? "");
      setLoading(false);
      // Referral link (?ref=CODE here or on /cards): prefill + validate.
      const ref = captureReferralCode();
      if (ref) {
        setReferralCode(ref);
        void validateCode(ref);
      }
    })();
  }, [router]);

  function resizeMembers(count: number) {
    setMembers((m) => {
      const next = [...m];
      while (next.length < count) {
        next.push({ displayName: "", title: "", company: "", username: "" });
      }
      return next.slice(0, count);
    });
  }

  const quantityMin = tier === "team" ? TEAM_MIN_CARDS : 1;
  const quantityMax = tier === "team" ? 200 : SINGLE_TIER_MAX_CARDS;

  function applyQuantity(count: number) {
    setQuantity(count);
    setQuantityText(String(count));
    if (tier === "team") resizeMembers(count);
  }

  function changeTier(t: CardTier) {
    setTier(t);
    setQuantityHint("");
    if (t === "team") {
      const count = Math.max(quantity, TEAM_MIN_CARDS);
      setQuantity(count);
      setQuantityText(String(count));
      resizeMembers(count);
    } else if (quantity > SINGLE_TIER_MAX_CARDS) {
      setQuantity(SINGLE_TIER_MAX_CARDS);
      setQuantityText(String(SINGLE_TIER_MAX_CARDS));
    }
  }

  // Typing: keep exactly what the user typed (digits only, may be empty).
  // A valid in-range value updates the price live; anything else waits
  // for blur, where it is clamped with a clear hint.
  function typeQuantity(raw: string) {
    const digits = raw.replace(/\D/g, "").slice(0, 3);
    setQuantityText(digits);
    setQuantityHint("");
    const value = Number(digits);
    if (digits && value >= quantityMin && value <= quantityMax) {
      setQuantity(value);
      if (tier === "team") resizeMembers(value);
    }
  }

  function settleQuantity() {
    const value = Number(quantityText);
    if (!quantityText || value < quantityMin) {
      applyQuantity(quantityMin);
      setQuantityHint(
        tier === "team"
          ? `Team orders start at ${TEAM_MIN_CARDS} cards.`
          : "Minimum 1 card.",
      );
    } else if (value > quantityMax) {
      applyQuantity(quantityMax);
      setQuantityHint(
        tier === "team"
          ? `Maximum ${quantityMax} cards online - contact us for more.`
          : `Up to ${SINGLE_TIER_MAX_CARDS} cards here. For ${TEAM_MIN_CARDS} or more, choose Team above.`,
      );
    } else {
      applyQuantity(value);
      setQuantityHint("");
    }
  }

  function stepQuantity(delta: number) {
    const base = Number(quantityText) || quantity;
    const next = Math.min(Math.max(base + delta, quantityMin), quantityMax);
    applyQuantity(next);
    setQuantityHint("");
  }

  const priced = useMemo(() => {
    try {
      return priceOrder([{ tier, quantity }], {
        discountPercent,
        deliveryNgn: DELIVERY_FEE_NGN,
      });
    } catch {
      return null;
    }
  }, [tier, quantity, discountPercent]);

  async function validateCode(raw: string) {
    const code = raw.trim().toUpperCase();
    if (!code) return;
    const supabase = createClient();
    const { data, error } = await supabase.rpc("validate_referral_code", { p_code: code });
    const result = data as { valid?: boolean; discount_percent?: number } | null;
    if (!error && result?.valid) {
      setDiscountPercent(result.discount_percent ?? 0);
      setCodeState("valid");
    } else {
      setDiscountPercent(0);
      setCodeState("invalid");
    }
  }

  async function placeOrder() {
    const typed = Number(quantityText);
    if (!quantityText || typed < quantityMin || typed > quantityMax) {
      settleQuantity();
      toast({ title: "Check the quantity", description: "We adjusted it to the allowed range." });
      return;
    }
    setBusy(true);
    try {
      const token = await authToken();
      if (!token) throw new Error("Please sign in again");
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          tier,
          quantity,
          cards: tier === "team" ? members.slice(0, quantity) : undefined,
          contactName,
          contactEmail,
          contactPhone,
          deliveryAddress: address,
          deliveryCity: city,
          deliveryState: "FCT",
          deliveryNote: note || undefined,
          referralCode: codeState === "valid" ? referralCode.trim().toUpperCase() : undefined,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        error?: string;
        order?: PlacedOrder;
      };
      if (!res.ok || !json.order) throw new Error(json.error ?? "Could not place order");
      // Hold the success tick briefly before the payment panel replaces the form.
      setJustPlaced(true);
      await new Promise((resolve) => setTimeout(resolve, 750));
      setPlaced(json.order);
      toast({ title: "Order placed", description: `Reference ${json.order.reference}` });
    } catch (err) {
      toast({
        title: "Could not place order",
        description: err instanceof Error ? err.message : "Please try again",
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page-canvas flex min-h-screen flex-col">
      <Navigation />
      <main id="main-content" className="flex-1 px-4 pb-16 pt-24 sm:px-6 sm:pt-28">
        <PageIn className="mx-auto max-w-2xl space-y-6">
          <div>
            <h1 className="font-heading text-2xl font-semibold text-navy-ink">Checkout</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Delivery within {DELIVERY_AREA_LABEL} only, flat {formatNaira(DELIVERY_FEE_NGN)}.
              Payment is by bank transfer - upload your receipt after ordering.
            </p>
          </div>

          <CheckoutSteps
            current={
              placed
                ? 2
                : contactName && contactPhone && address && city
                  ? 2
                  : 1
            }
          />

          {loading ? (
            <p className="text-sm text-muted-foreground">Loading your design...</p>
          ) : !design ? (
            <div className="rounded-2xl border border-border bg-card p-4">
              <p className="text-sm text-muted-foreground">
                Save a card design first, then come back to order it.
              </p>
              <Link href="/cards/design" className="mt-3 inline-flex min-h-11 items-center font-semibold text-gold">
                Design your card
              </Link>
            </div>
          ) : placed ? (
            <div className="space-y-4">
              <div className="relative flex items-start gap-4 rounded-2xl border border-primary/40 bg-card p-4">
                <span className="relative shrink-0">
                  <OrderSuccessMark />
                  <ConfettiLite key={placed.id} />
                </span>
                <div>
                  <h2 className="font-heading text-lg font-semibold text-navy-ink">
                    Order {placed.reference} placed
                  </h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Pay {formatNaira(placed.total_ngn)} online with Paystack, or
                    transfer using {placed.reference} as the narration and upload
                    your receipt below.
                  </p>
                </div>
              </div>
              <PaymentPanel
                orderId={placed.id}
                reference={placed.reference}
                totalNgn={placed.total_ngn}
                onUploaded={() => router.push("/orders")}
              />
              <Link href="/orders" className="inline-flex min-h-11 items-center font-semibold text-gold">
                View my orders
              </Link>
            </div>
          ) : (
            <>
              <section className="space-y-4 rounded-2xl border border-border bg-card p-4">
                <h2 className="font-heading text-lg font-semibold text-navy-ink">Your card</h2>
                <p className="text-sm text-muted-foreground">
                  Saved design: {TIER_LABELS[design.tier]} - {design.displayName || "no name yet"}
                </p>
                <div className="grid gap-2 sm:grid-cols-3">
                  {(["essential", "premium", "team"] as CardTier[]).map((t) => {
                    const disabled = t !== "team" && design.tier !== t;
                    return (
                      <button
                        key={t}
                        type="button"
                        disabled={disabled}
                        onClick={() => changeTier(t)}
                        className={`lift rounded-xl border p-3 text-left text-sm transition-colors ${
                          tier === t ? "border-primary bg-primary/10" : "border-border hover:border-primary/50"
                        } ${disabled ? "opacity-40" : ""}`}
                      >
                        <span className="font-semibold text-navy-ink">{TIER_LABEL[t]}</span>
                        <span className="block text-muted-foreground">
                          {formatNaira(CARD_PRICES[t])} per card
                          {t === "team" ? `, min ${TEAM_MIN_CARDS}` : ""}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="quantity">Quantity</Label>
                  <div className="flex items-stretch gap-2">
                    <button
                      type="button"
                      aria-label="One fewer card"
                      onClick={() => stepQuantity(-1)}
                      disabled={(Number(quantityText) || quantity) <= quantityMin}
                      className="flex min-h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-input bg-card text-navy-ink transition-colors hover:border-primary/60 disabled:opacity-40"
                    >
                      <Minus className="size-4" />
                    </button>
                    <Input
                      id="quantity"
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      autoComplete="off"
                      aria-describedby="quantity-hint"
                      className="min-h-11 w-full min-w-0 text-center text-base font-semibold"
                      value={quantityText}
                      onChange={(e) => typeQuantity(e.target.value)}
                      onBlur={settleQuantity}
                      onFocus={(e) => e.target.select()}
                    />
                    <button
                      type="button"
                      aria-label="One more card"
                      onClick={() => stepQuantity(1)}
                      disabled={(Number(quantityText) || quantity) >= quantityMax}
                      className="flex min-h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-input bg-card text-navy-ink transition-colors hover:border-primary/60 disabled:opacity-40"
                    >
                      <Plus className="size-4" />
                    </button>
                  </div>
                  <p id="quantity-hint" role={quantityHint ? "alert" : undefined} className={`text-xs ${quantityHint ? "font-medium text-destructive" : "text-muted-foreground"}`}>
                    {quantityHint ||
                      (tier === "team"
                        ? `Team orders start at ${TEAM_MIN_CARDS} cards. Type any number up to ${quantityMax}.`
                        : `Type 1 to ${SINGLE_TIER_MAX_CARDS} cards. For ${TEAM_MIN_CARDS} or more, choose Team above.`)}
                  </p>
                </div>
                {tier === "team" && (
                  <div className="space-y-3">
                    <p className="text-sm text-muted-foreground">
                      One matching design, a QR per person. Add each person below.
                    </p>
                    {members.slice(0, quantity).map((member, i) => (
                      <div key={i} className="grid gap-2 rounded-xl border border-border p-3 sm:grid-cols-2">
                        {(["displayName", "title", "company", "username"] as const).map((field) => (
                          <Input
                            key={field}
                            aria-label={`Card ${i + 1} ${field}`}
                            placeholder={
                              field === "displayName" ? `Card ${i + 1} full name`
                              : field === "username" ? "VibeLink username"
                              : field === "title" ? "Title"
                              : "Company"
                            }
                            value={member[field]}
                            onChange={(e) =>
                              setMembers((m) =>
                                m.map((row, j) => (j === i ? { ...row, [field]: e.target.value } : row)),
                              )
                            }
                          />
                        ))}
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="space-y-4 rounded-2xl border border-border bg-card p-4">
                <h2 className="font-heading text-lg font-semibold text-navy-ink">Delivery</h2>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="contactName">Full name</Label>
                    <Input id="contactName" value={contactName} onChange={(e) => setContactName(e.target.value)} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="contactPhone">Phone</Label>
                    <Input id="contactPhone" value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} />
                  </div>
                  <div className="space-y-2 sm:col-span-2">
                    <Label htmlFor="contactEmail">Email</Label>
                    <Input id="contactEmail" type="email" value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} />
                  </div>
                  <div className="space-y-2 sm:col-span-2">
                    <Label htmlFor="address">Delivery address (FCT, Abuja)</Label>
                    <Textarea id="address" value={address} onChange={(e) => setAddress(e.target.value)} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="city">Area / city</Label>
                    <Input id="city" value={city} onChange={(e) => setCity(e.target.value)} placeholder="e.g. Wuse 2" />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="note">Delivery note (optional)</Label>
                    <Input id="note" value={note} onChange={(e) => setNote(e.target.value)} />
                  </div>
                </div>
              </section>

              <section className="space-y-4 rounded-2xl border border-border bg-card p-4">
                <h2 className="font-heading text-lg font-semibold text-navy-ink">Referral code</h2>
                <div className="flex gap-2">
                  <Input
                    aria-label="Referral code"
                    value={referralCode}
                    onChange={(e) => {
                      setReferralCode(e.target.value.toUpperCase());
                      setCodeState("idle");
                      setDiscountPercent(0);
                    }}
                    placeholder="Optional"
                  />
                  <Button type="button" variant="outline" onClick={() => validateCode(referralCode)}>
                    Apply
                  </Button>
                </div>
                {codeState === "valid" && (
                  <p className="text-sm font-medium text-teal">
                    Code applied - {discountPercent}% off your cards.
                  </p>
                )}
                {codeState === "invalid" && (
                  <p className="text-sm font-medium text-destructive">That code is not valid.</p>
                )}
                {priced && (
                  <dl className="space-y-1 border-t border-border pt-3 text-sm">
                    <div className="flex justify-between">
                      <dt className="text-muted-foreground">Cards ({priced.cardCount})</dt>
                      <dd>{formatNaira(priced.subtotalNgn)}</dd>
                    </div>
                    {priced.discountNgn > 0 && (
                      <div className="flex justify-between">
                        <dt className="text-muted-foreground">Referral discount</dt>
                        <dd>-{formatNaira(priced.discountNgn)}</dd>
                      </div>
                    )}
                    <div className="flex justify-between">
                      <dt className="text-muted-foreground">Delivery (FCT)</dt>
                      <dd>{formatNaira(priced.deliveryNgn)}</dd>
                    </div>
                    <div className="flex justify-between text-base font-semibold">
                      <dt>Total</dt>
                      <dd>{formatNaira(priced.totalNgn)}</dd>
                    </div>
                  </dl>
                )}
                <ConfirmButton
                  state={justPlaced ? "success" : busy ? "pending" : "idle"}
                  idleLabel="Place order"
                  pendingLabel="Placing order..."
                  successLabel="Order placed"
                  className="w-full"
                  onClick={placeOrder}
                  disabled={!priced}
                />
              </section>
            </>
          )}
        </PageIn>
      </main>
      <Footer />
      {/* Clearance so the fixed BottomNav never covers the footer */}
      <div aria-hidden="true" className="h-20 bg-navy md:h-24" />
      <BottomNav />
    </div>
  );
}
