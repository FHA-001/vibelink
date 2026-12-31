"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { AppHeader } from "@/components/app-header";
import { BottomNav } from "@/components/bottom-nav";
import { Navigation } from "@/components/navigation";
import { Footer } from "@/components/footer";
import { Skeleton } from "@/components/ui/skeleton";
import { CardDesigner } from "@/components/cards/card-designer";
import { getCurrentUser, getUserProfile, isCurrentUserAdmin } from "@/lib/auth";
import {
  coerceToTier,
  defaultDesign,
  getMyCardDesign,
  type CardDesign,
  type CardTier,
} from "@/lib/card-design";
import { loadCardDraft, readTierParam } from "@/lib/card-draft";

// Shown in the preview QR code until the visitor signs in
const SAMPLE_USERNAME = "yourname";

function applyTier(design: CardDesign, tier: CardTier | null): CardDesign {
  if (!tier) return design;
  return tier === "premium" ? { ...design, tier: "premium" } : coerceToTier(design, "essential");
}

export default function CardDesignPage() {
  const router = useRouter();
  const [auth, setAuth] = useState<"loading" | "in" | "out">("loading");
  const [username, setUsername] = useState(SAMPLE_USERNAME);
  const [initial, setInitial] = useState<CardDesign | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [restored, setRestored] = useState(false);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      const tier = readTierParam(new URLSearchParams(window.location.search).get("tier"));
      const draft = loadCardDraft();

      let user = null;
      try {
        user = await getCurrentUser();
      } catch {
        user = null;
      }

      // Visitors who are not signed in can design freely. They sign in only to save.
      if (!user) {
        if (cancelled) return;
        setUsername(SAMPLE_USERNAME);
        setInitial(applyTier(draft ?? defaultDesign({}), tier));
        setIsAdmin(false);
        setRestored(false);
        setAuth("out");
        return;
      }

      try {
        const profile = await getUserProfile(user.id);
        if (!profile) {
          router.push("/complete-profile");
          return;
        }

        const [saved, admin] = await Promise.all([getMyCardDesign(), isCurrentUserAdmin()]);
        if (cancelled) return;

        const seeded = defaultDesign({
          name: profile.full_name,
          title: profile.job_title,
          company: profile.company_school,
        });

        let base: CardDesign = saved ?? seeded;
        let wasRestored = false;
        if (draft) {
          base = {
            ...draft,
            displayName: draft.displayName || seeded.displayName,
            title: draft.title || seeded.title,
            company: draft.company || seeded.company,
          };
          wasRestored = true;
        }

        setUsername(profile.username);
        setInitial(applyTier(base, tier));
        setIsAdmin(admin);
        setRestored(wasRestored);
        setAuth("in");
      } catch (error) {
        console.error("Could not load the card designer:", error);
        router.push("/signin");
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [router]);

  const loggedIn = auth === "in";
  const ready = auth !== "loading" && initial !== null;

  return (
    <div
      className={
        loggedIn
          ? "page-canvas flex min-h-screen flex-col pb-24 md:pb-28"
          : "page-canvas flex min-h-screen flex-col"
      }
    >
      {auth === "in" && <AppHeader />}
      {auth === "out" && <Navigation />}
      <main
        id="main-content"
        className={
          auth === "out" ? "flex-1 px-4 pb-8 pt-24 sm:px-6 sm:pt-28" : "flex-1 px-4 py-8 sm:px-6"
        }
      >
        <div className="mx-auto max-w-6xl">
          <Link
            href="/cards"
            className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground transition-colors hover:text-navy-ink"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Back to cards
          </Link>

          <h1 className="mt-4 font-heading text-3xl font-semibold sm:text-4xl">Design your card</h1>
          <p className="mt-2 max-w-2xl text-muted-foreground">
            Choose a look and check the preview. The QR code on the card opens your own VibeLink
            profile. Orders are open now - save your design, then order it at checkout for delivery in Abuja (FCT).
          </p>

          <div className="mt-8">
            {ready && initial ? (
              <CardDesigner
                username={username}
                initial={initial}
                isAdmin={isAdmin}
                loggedIn={loggedIn}
                restoredDraft={restored}
              />
            ) : (
              <div aria-busy="true">
                <span className="sr-only" role="status">
                  Loading the designer
                </span>
                <div className="grid gap-8 lg:grid-cols-2">
                  <Skeleton className="h-[34rem] w-full rounded-3xl" />
                  <Skeleton className="h-[34rem] w-full rounded-3xl" />
                </div>
              </div>
            )}
          </div>
        </div>
      </main>
      {loggedIn ? <BottomNav /> : auth === "out" ? <Footer /> : null}
    </div>
  );
}