"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { AppHeader } from "@/components/app-header";
import { BottomNav } from "@/components/bottom-nav";
import { Skeleton } from "@/components/ui/skeleton";
import { CardDesigner } from "@/components/cards/card-designer";
import { getCurrentUser, getUserProfile, isCurrentUserAdmin } from "@/lib/auth";
import { defaultDesign, getMyCardDesign, type CardDesign } from "@/lib/card-design";

export default function CardDesignPage() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [username, setUsername] = useState("");
  const [initial, setInitial] = useState<CardDesign | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const user = await getCurrentUser();
        if (!user) {
          router.push(`/signin?redirect=${encodeURIComponent("/cards/design")}`);
          return;
        }

        const profile = await getUserProfile(user.id);
        if (!profile) {
          router.push("/complete-profile");
          return;
        }

        const [saved, admin] = await Promise.all([getMyCardDesign(), isCurrentUserAdmin()]);
        if (cancelled) return;

        setUsername(profile.username);
        setInitial(
          saved ??
            defaultDesign({
              name: profile.full_name,
              title: profile.job_title,
              company: profile.company_school,
            })
        );
        setIsAdmin(admin);
        setReady(true);
      } catch (error) {
        console.error("Could not load the card designer:", error);
        router.push("/signin");
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [router]);

  return (
    <div className="page-canvas flex min-h-screen flex-col pb-24 md:pb-28">
      <AppHeader />
      <main id="main-content" className="flex-1 px-4 py-8 sm:px-6">
        <div className="mx-auto max-w-6xl">
          <Link
            href="/cards"
            className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground transition-colors hover:text-navy"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Back to cards
          </Link>

          <h1 className="mt-4 font-heading text-3xl font-semibold sm:text-4xl">Design your card</h1>
          <p className="mt-2 max-w-2xl text-muted-foreground">
            Choose a look and check the preview. The QR code on the back opens your own VibeLink
            profile. Orders are not open yet, but your saved design will be ready when they are.
          </p>

          <div className="mt-8">
            {ready && initial ? (
              <CardDesigner username={username} initial={initial} isAdmin={isAdmin} />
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
      <BottomNav />
    </div>
  );
}