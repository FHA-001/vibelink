import type { Metadata } from "next";
import Link from "next/link";
import { Check, QrCode, Smartphone, Wifi } from "lucide-react";
import { Navigation } from "@/components/navigation";
import { Footer } from "@/components/footer";
import { Reveal } from "@/components/motion";
import { ReferralCapture } from "@/components/referral-capture";
import { buttonVariants } from "@/components/ui/button";
import { CARD_PRICES, formatNaira } from "@/lib/card-pricing";

export const metadata: Metadata = {
  title: "VibeLink Cards | NFC and QR cards for your profile",
  description:
    "A personalised card with an NFC chip and a printed QR code that opens your free VibeLink profile. Orders are open now, with delivery in Abuja (FCT).",
};

// Prices live in lib/card-pricing.ts. Edit the lists here.
const TIERS = [
  {
    name: "Essential",
    price: formatNaira(CARD_PRICES.essential),
    note: "per card",
    blurb: "Design it yourself in minutes, from our ready-made looks.",
    features: [
      "3 layouts and 4 fonts",
      "Light or dark card, with 6 accent colours",
      "Your name, title and your own QR code on the front",
      "Printed in full colour, front and back",
      "NFC chip set to your profile",
      "Standard packaging",
    ],
    highlight: false,
  },
  {
    name: "Premium",
    price: formatNaira(CARD_PRICES.premium),
    note: "per card",
    blurb: "Make it truly yours, with your own logo and colours.",
    features: [
      "Everything in Essential",
      "Upload your logo and place it on the front, the back, or both",
      "19 layouts and 10 fonts",
      "Any colour for the whole card, from a colour grid or your own hex code",
      "Premium presentation box",
    ],
    highlight: true,
  },
  {
    name: "Team",
    price: formatNaira(CARD_PRICES.team),
    note: "per card, from 5 cards",
    blurb: "Matching cards for a company or group.",
    features: [
      "One company design made by us, with your logo and colours",
      "Each person gets their own name, title and QR code",
      "Each person has their own free profile",
      "The same price per card at any quantity from 5 up",
      "Want a different look for each person? Choose Premium",
    ],
    highlight: false,
  },
];

const STEPS = [
  {
    title: "Create your free profile",
    text: "Your VibeLink profile is free, with or without a card.",
  },
  {
    title: "Design your card",
    text: "Pick Essential or Premium and see your card change as you go. Your own profile link becomes the QR code.",
  },
  {
    title: "We print and set it up",
    text: "We print your card and set the NFC chip, then test it before it ships.",
  },
  {
    title: "Tap or scan to share",
    text: "People tap the card or scan the code, and your profile opens in their browser.",
  },
];

const FAQ = [
  {
    q: "Do the people I meet need an app?",
    a: "No. Your profile opens in their phone's browser, whether they tap the card or scan the QR code.",
  },
  {
    q: "Which phones can tap the card?",
    a: "Most recent iPhones and Android phones can read NFC. The printed QR code works on any phone with a camera, so nobody is left out.",
  },
  {
    q: "Is my profile free?",
    a: "Yes. The VibeLink profile is free. The card is a one-time purchase.",
  },
  {
    q: "Can I change my details later?",
    a: "Yes. Update your profile at any time. The card keeps pointing to it, so you never need a new card for a new job title or phone number.",
  },
  {
    q: "Can I put my own logo on the card?",
    a: "Yes, with the Premium card. You upload your logo and place it where you like. Only upload a logo you have the right to use.",
  },
  {
    q: "Why is there a plain edge around the card?",
    a: "Our printer cannot print right to the very edge of a card. Every design has a clean border built in, so nothing important is ever cut off.",
  },
  {
    q: "How do team orders work?",
    a: "Everyone on the team creates their own free profile first. You send us the list of usernames and your logo, and we make one matching design with each person's name and QR code on it.",
  },
  {
    q: "What about delivery?",
    a: "Delivery is available in Abuja (FCT) only for now, and is charged separately at checkout.",
  },
  {
    q: "When can I order?",
    a: "Orders are open now. Design and save your card, then place your order at checkout. Delivery is in Abuja (FCT).",
  },
];

export default function CardsPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <Navigation />
      <main id="main-content" className="flex-1 pt-24 sm:pt-28">
        {/* Intro */}
        <section className="bg-background px-4 pb-16 pt-8 sm:px-6 lg:px-8">
          <div className="mx-auto grid max-w-7xl items-center gap-10 lg:grid-cols-2 lg:gap-14">
            <Reveal>
              <ReferralCapture />
              <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/40 bg-primary/12 px-3 py-1.5 text-xs font-semibold text-gold">
                <Wifi className="size-3.5" aria-hidden="true" />
                Orders open now
              </span>
              <h1 className="mt-5 font-heading text-4xl font-semibold leading-tight sm:text-5xl">
                Tap or scan. Your profile opens.
              </h1>
              <p className="mt-5 max-w-xl text-lg leading-relaxed text-muted-foreground">
                A personalised card with an NFC chip and your own printed QR code. It opens your free
                VibeLink profile on any phone, with no app to install.
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link href="/cards/design" className={buttonVariants({ size: "lg" })}>
                  Design your card
                </Link>
                <a
                  href="#options"
                  className={buttonVariants({ variant: "outline", size: "lg" })}
                >
                  See the options
                </a>
                <a
                  href="#order"
                  className={buttonVariants({ variant: "outline", size: "lg" })}
                >
                  Order yours
                </a>
              </div>
            </Reveal>
            <Reveal>
              <img
                src="/images/vibelink-nfc-card.webp"
                alt="Concept design of the VibeLink NFC card with a printed QR code"
                width={1200}
                height={675}
                decoding="async"
                className="mx-auto w-full max-w-md rounded-2xl shadow-2xl"
              />
            </Reveal>
          </div>
        </section>

        {/* Options */}
        <section id="options" className="bg-background px-4 py-16 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-7xl">
            <Reveal className="max-w-2xl">
              <h2 className="font-heading text-3xl font-semibold sm:text-4xl">Choose your card</h2>
              <p className="mt-3 text-muted-foreground">
                One-time prices. Delivery is charged separately, at what it actually costs.
              </p>
            </Reveal>

            <div className="mt-10 grid gap-6 lg:grid-cols-3">
              {TIERS.map((tier) => (
                <Reveal key={tier.name}>
                  <article
                    className={`flex h-full flex-col rounded-3xl border bg-card p-6 shadow-card sm:p-8 ${
                      tier.highlight ? "border-primary ring-2 ring-primary/30" : "border-border"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <h3 className="font-heading text-xl font-semibold">{tier.name}</h3>
                      {tier.highlight && (
                        <span className="rounded-full bg-primary/15 px-3 py-1 text-xs font-semibold text-gold">
                          Recommended
                        </span>
                      )}
                    </div>
                    <p className="mt-2 text-sm text-muted-foreground">{tier.blurb}</p>
                    <p className="mt-6 flex flex-wrap items-baseline gap-x-2">
                      <span className="font-heading text-4xl font-semibold text-navy-ink">{tier.price}</span>
                      <span className="text-sm text-muted-foreground">{tier.note}</span>
                    </p>
                    <ul className="mt-6 flex-1 space-y-3">
                      {tier.features.map((feature) => (
                        <li key={feature} className="flex items-start gap-2.5 text-sm">
                          <Check className="mt-0.5 size-4 shrink-0 text-gold" aria-hidden="true" />
                          <span>{feature}</span>
                        </li>
                      ))}
                    </ul>
                    <Link
                      href={
                        tier.name === "Team"
                          ? "/checkout"
                          : `/cards/design?tier=${tier.name.toLowerCase()}`
                      }
                      className={buttonVariants({
                        variant: tier.highlight ? "default" : "outline",
                        size: "lg",
                        className: "mt-8 w-full",
                      })}
                    >
                      {tier.name === "Team" ? "Order Team cards" : `Design your ${tier.name} card`}
                    </Link>
                  </article>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* How it works */}
        <section className="bg-card px-4 py-16 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-7xl">
            <Reveal className="max-w-2xl">
              <h2 className="font-heading text-3xl font-semibold sm:text-4xl">How it works</h2>
            </Reveal>
            <ol className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {STEPS.map((step, index) => (
                <li key={step.title} className="rounded-2xl border border-border bg-background p-5">
                  <span className="flex size-9 items-center justify-center rounded-full bg-primary/15 text-sm font-semibold text-gold">
                    {index + 1}
                  </span>
                  <h3 className="mt-4 font-heading text-base font-semibold">{step.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{step.text}</p>
                </li>
              ))}
            </ol>
            <div className="mt-8 flex flex-wrap items-center gap-6 text-sm text-muted-foreground">
              <span className="inline-flex items-center gap-2">
                <Smartphone className="size-4 text-gold" aria-hidden="true" />
                Tap with NFC
              </span>
              <span className="inline-flex items-center gap-2">
                <QrCode className="size-4 text-gold" aria-hidden="true" />
                Or scan the printed QR code
              </span>
            </div>
          </div>
        </section>

        {/* Order */}
        <section id="order" className="relative bg-navy px-4 py-16 text-ivory sm:px-6 lg:px-8">
          <span id="reserve" className="absolute -top-24" aria-hidden="true" />
          <div className="mx-auto max-w-3xl text-center">
            <h2 className="font-heading text-3xl font-semibold text-ivory sm:text-4xl">
              Orders are open
            </h2>
            <p className="mx-auto mt-4 max-w-xl text-ivory/75">
              Design your card, save it, and place your order at checkout. Delivery is in Abuja
              (FCT).
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Link href="/cards/design" className={buttonVariants({ size: "lg" })}>
                Design your card
              </Link>
              <Link
                href="/checkout"
                className={buttonVariants({
                  variant: "outline",
                  size: "lg",
                  className: "border-ivory/40 bg-transparent text-ivory hover:bg-ivory/10 hover:text-ivory",
                })}
              >
                Go to checkout
              </Link>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section className="bg-background px-4 py-16 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-3xl">
            <Reveal>
              <h2 className="font-heading text-3xl font-semibold sm:text-4xl">Questions</h2>
            </Reveal>
            <div className="mt-8 divide-y divide-border rounded-2xl border border-border bg-card">
              {FAQ.map((item) => (
                <details key={item.q} className="group p-5">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium text-navy-ink">
                    {item.q}
                    <span
                      aria-hidden="true"
                      className="text-gold transition-transform group-open:rotate-45"
                    >
                      +
                    </span>
                  </summary>
                  <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{item.a}</p>
                </details>
              ))}
            </div>
            <p className="mt-8 text-center text-sm text-muted-foreground">
              Something else?{" "}
              <Link
                href="/contact"
                className="font-semibold text-gold underline underline-offset-4 transition-colors hover:text-navy-ink"
              >
                Contact us
              </Link>
            </p>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}