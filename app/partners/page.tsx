import type { Metadata } from "next";
import { BadgePercent, Building2, HandCoins, ShieldCheck, TrendingUp, UserCheck } from "lucide-react";
import { Navigation } from "@/components/navigation";
import { Footer } from "@/components/footer";
import { PartnerApplicationForm } from "@/components/partner-application-form";
import { Reveal, Stagger, StaggerItem } from "@/components/motion";
import { STANDARD_PARTNER_TERMS, TEAM_MIN_CARDS } from "@/lib/partner-orders";

export const metadata: Metadata = {
  title: "VibeLink Partners | Earn commission on every card",
  description:
    "Apply to become a VibeLink referral partner. Your code gives customers 10% off their card, and you earn commission on every eligible card sale.",
};

const BENEFITS = [
  {
    icon: BadgePercent,
    title: "10% off for your customers",
    body: "Anyone who orders with your referral code gets 10% off the card price, so your recommendation comes with a real saving.",
  },
  {
    icon: HandCoins,
    title: "₦1,000 commission per card",
    body: "You earn ₦1,000 for every eligible card sold with your code, paid after the card is delivered.",
  },
  {
    icon: TrendingUp,
    title: "₦1,500 after 50 sales",
    body: "Once you pass 50 eligible card sales, your commission rises to ₦1,500 per card for every sale after that.",
  },
  {
    icon: Building2,
    title: "Team cards count too",
    body: `Company and team orders (minimum ${TEAM_MIN_CARDS} cards) are eligible, and every card in the order earns commission. One company order can be worth a lot.`,
  },
  {
    icon: UserCheck,
    title: "Approval first, code second",
    body: "Every application is reviewed by a person. Your code is only created once you are approved, so codes cannot be abused.",
  },
  {
    icon: ShieldCheck,
    title: "Bank details stay private",
    body: "We never ask for bank details on this form. They are collected only after approval, so your commission can be paid to you.",
  },
];

const STEPS = [
  {
    title: "Apply below",
    body: "Tell us who you are and how you plan to promote VibeLink. It takes a few minutes.",
  },
  {
    title: "Get approved",
    body: "We review every application. If approved, you receive your own referral code and we collect your bank details.",
  },
  {
    title: "Share your code",
    body: "Customers get 10% off with your code. You earn commission on every eligible card, with a monthly statement.",
  },
];

export default function PartnersPage() {
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <Navigation />
      <main id="main-content" className="flex-1">
        <section className="px-4 pb-16 pt-24 sm:px-6 lg:px-8">
          <Reveal className="mx-auto max-w-4xl text-center">
            <h1 className="mb-6 text-4xl font-semibold leading-tight text-foreground sm:text-5xl">
              Earn with every VibeLink card you introduce
            </h1>
            <p className="text-lg text-muted-foreground">
              VibeLink cards are opening for orders soon. Apply now to become
              a referral partner, and be ready with your code when orders
              open. Your customers save{" "}
              {STANDARD_PARTNER_TERMS.discountPercent}%, you earn on every
              card.
            </p>
          </Reveal>
        </section>

        <section className="px-4 pb-16 sm:px-6 lg:px-8">
          <Stagger className="mx-auto grid max-w-5xl gap-6 md:grid-cols-2 lg:grid-cols-3">
            {BENEFITS.map((benefit) => (
              <StaggerItem key={benefit.title} className="h-full">
              <div className="lift h-full rounded-3xl border border-border bg-card p-6 text-left">
                <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-primary/10">
                  <benefit.icon className="h-6 w-6 text-gold" aria-hidden="true" />
                </div>
                <h2 className="mb-2 text-lg font-semibold text-foreground">
                  {benefit.title}
                </h2>
                <p className="text-sm text-muted-foreground">{benefit.body}</p>
              </div>
              </StaggerItem>
            ))}
          </Stagger>
        </section>

        <section className="bg-muted/30 px-4 py-16 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-4xl">
            <h2 className="mb-10 text-center text-3xl font-semibold text-foreground">
              How it works
            </h2>
            <Stagger className="grid gap-6 md:grid-cols-3">
              {STEPS.map((step, index) => (
                <StaggerItem key={step.title} className="h-full">
                <div className="lift h-full rounded-3xl border border-border bg-card p-6 text-left">
                  <p className="mb-3 text-sm font-semibold text-gold">
                    Step {index + 1}
                  </p>
                  <h3 className="mb-2 text-lg font-semibold text-foreground">
                    {step.title}
                  </h3>
                  <p className="text-sm text-muted-foreground">{step.body}</p>
                </div>
                </StaggerItem>
              ))}
            </Stagger>
            <p className="mx-auto mt-10 max-w-2xl text-center text-sm text-muted-foreground">
              The same standard terms apply to every partner. Commission is
              earned on eligible sales only: the code is entered at checkout,
              the order is paid in full and delivered, and it is not
              cancelled or refunded. Purchases for yourself or your own
              staff get the discount but do not earn commission.
            </p>
          </div>
        </section>

        <section className="px-4 py-16 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl">
            <h2 className="mb-3 text-center text-3xl font-semibold text-foreground">
              Apply to become a partner
            </h2>
            <p className="mb-10 text-center text-muted-foreground">
              No bank details needed now - those come after approval.
            </p>
            <PartnerApplicationForm />
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
