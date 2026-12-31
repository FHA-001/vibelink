"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { notFound, useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { AdminShell } from "@/components/admin/admin-shell";
import { CardDesigner } from "@/components/cards/card-designer";
import { fetchAdminJson, sendAdminJson } from "@/lib/auth";
import { cardDesignFromRow, defaultDesign, type CardDesign } from "@/lib/card-design";
import type { PreparedCard } from "@/lib/prepared-cards";

type DetailResponse = { card: PreparedCard & { design: Record<string, unknown> } };
type CheckResponse = { status: "invalid" | "available" | "taken" | "reserved"; email?: string | null };

const USERNAME_RE = /^[a-z0-9_]{3,20}$/;

function PreparedCardDesign() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const editId = searchParams.get("id");
  const usernameParam = searchParams.get("username");

  const [denied, setDenied] = useState(false);
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState<"setup" | "design">("setup");

  const [username, setUsername] = useState("");
  const [usernameLocked, setUsernameLocked] = useState(false);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [note, setNote] = useState("");

  const [check, setCheck] = useState<CheckResponse | null>(null);
  const [checking, setChecking] = useState(false);
  const [initial, setInitial] = useState<CardDesign | null>(null);
  const [formError, setFormError] = useState("");
  const checkSeq = useRef(0);

  // Load an existing prepared card for editing
  useEffect(() => {
    if (!editId) {
      setLoading(false);
      if (usernameParam) setUsername(usernameParam.toLowerCase());
      return;
    }

    let cancelled = false;
    (async () => {
      const res = await fetchAdminJson<DetailResponse>(`/api/admin/prepared-cards?id=${editId}`);
      if (cancelled) return;
      if (res.status === 404) {
        setDenied(true);
        return;
      }
      if (!res.ok || !res.data) {
        setFormError("Could not load the prepared card.");
        setLoading(false);
        return;
      }
      const card = res.data.card;
      setUsername(card.username);
      setUsernameLocked(true);
      setFullName(card.fullName);
      setEmail(card.email ?? "");
      setNote(card.note ?? "");
      setInitial(cardDesignFromRow(card.design));
      setMode("design");
      setLoading(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [editId, usernameParam]);

  // Live username check (new cards only)
  useEffect(() => {
    if (usernameLocked || mode === "design") return;
    const value = username.trim().toLowerCase();
    if (!USERNAME_RE.test(value)) {
      setCheck(null);
      return;
    }
    const seq = ++checkSeq.current;
    setChecking(true);
    const timer = setTimeout(async () => {
      const res = await fetchAdminJson<CheckResponse>(
        `/api/admin/prepared-cards?check=${encodeURIComponent(value)}`
      );
      if (seq !== checkSeq.current) return;
      setChecking(false);
      setCheck(res.ok && res.data ? res.data : null);
    }, 400);
    return () => clearTimeout(timer);
  }, [username, usernameLocked, mode]);

  const startDesigning = useCallback(() => {
    const value = username.trim().toLowerCase();
    if (!USERNAME_RE.test(value)) {
      setFormError("Enter a valid username: 3-20 letters, numbers or underscores.");
      return;
    }
    if (check?.status === "taken") {
      setFormError("Someone already has that username.");
      return;
    }
    if (check?.status === "reserved") {
      setFormError("Another prepared card already uses that username.");
      return;
    }
    if (!fullName.trim()) {
      setFormError("Enter the person's name.");
      return;
    }
    setFormError("");
    setInitial((prev) => prev ?? defaultDesign({ name: fullName.trim() }));
    setMode("design");
  }, [username, check, fullName]);

  const handleSaveDesign = useCallback(
    async (design: CardDesign) => {
      const payload = {
        username: username.trim().toLowerCase(),
        fullName: fullName.trim(),
        email: email.trim() || null,
        note: note.trim() || null,
        design,
      };

      if (editId) {
        const res = await sendAdminJson("/api/admin/prepared-cards", "PATCH", {
          id: editId,
          fullName: payload.fullName,
          email: payload.email,
          note: payload.note,
          design,
        });
        return res.ok
          ? { success: true }
          : { success: false, error: "Could not save the prepared card." };
      }

      const res = await sendAdminJson("/api/admin/prepared-cards", "POST", payload);
      return res.ok
        ? { success: true }
        : { success: false, error: "Could not save the prepared card. Check the username is still free." };
    },
    [editId, username, fullName, email, note]
  );

  const handleSaved = useCallback(() => {
    setTimeout(() => router.push("/admin/prepared-cards"), 800);
  }, [router]);

  if (denied) notFound();

  const usernameStatus =
    usernameLocked || mode === "design"
      ? null
      : !username.trim()
        ? null
        : !USERNAME_RE.test(username.trim().toLowerCase())
          ? "invalid"
          : checking
            ? "checking"
            : check?.status ?? null;

  return (
    <AdminShell>
      <Link
        href="/admin/prepared-cards"
        className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground transition-colors hover:text-navy-ink"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Back to prepared cards
      </Link>

      <h1 className="mt-4 font-heading text-2xl font-semibold">
        {editId ? "Edit prepared card" : "New prepared card"}
      </h1>
      <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
        The QR code and NFC link point at /u/{username.trim().toLowerCase() || "username"} — the
        profile this person will create later.
      </p>

      {/* Who the card is for */}
      <section className="mt-6 rounded-2xl border border-border bg-card p-5 shadow-sm">
        <h2 className="font-heading text-lg font-semibold">Who is this card for?</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="pc-username">Username they will register</Label>
            <Input
              id="pc-username"
              value={username}
              onChange={(e) => setUsername(e.target.value.toLowerCase())}
              disabled={usernameLocked || mode === "design"}
              placeholder="e.g. amina_bello"
              maxLength={20}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
            />
            {usernameStatus === "checking" && (
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Loader2 className="size-3 animate-spin" aria-hidden="true" /> Checking…
              </p>
            )}
            {usernameStatus === "available" && (
              <p className="text-xs text-green-700">Username is free.</p>
            )}
            {usernameStatus === "taken" && (
              <p className="text-xs text-destructive">Someone already has that username.</p>
            )}
            {usernameStatus === "reserved" && (
              <p className="text-xs text-destructive">
                Already reserved by another prepared card{check?.email ? ` (${check.email})` : ""}.
              </p>
            )}
            {usernameStatus === "invalid" && (
              <p className="text-xs text-destructive">
                3-20 characters: letters, numbers and underscores only.
              </p>
            )}
          </div>
          <div className="space-y-2">
            <Label htmlFor="pc-name">Full name</Label>
            <Input
              id="pc-name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="The name printed on the card"
              maxLength={120}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="pc-email">Email (optional)</Label>
            <Input
              id="pc-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Only this email can claim the username"
              maxLength={200}
            />
            <p className="text-xs text-muted-foreground">
              Leave empty and release the card later to let anyone register the name.
            </p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="pc-note">Note (optional)</Label>
            <Textarea
              id="pc-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. met at the Lagos meetup, print 2 cards"
              maxLength={500}
              rows={2}
            />
          </div>
        </div>

        {formError && (
          <p role="alert" className="mt-3 text-sm text-destructive">
            {formError}
          </p>
        )}

        {mode === "setup" && !loading && (
          <Button className="mt-5" onClick={startDesigning} disabled={checking}>
            Start designing
          </Button>
        )}
      </section>

      {/* The designer */}
      <div className="mt-8">
        {loading ? (
          <div className="flex justify-center py-16" aria-busy="true">
            <Loader2 className="size-8 animate-spin text-gold" aria-hidden="true" />
            <span className="sr-only">Loading</span>
          </div>
        ) : mode === "design" && initial ? (
          <CardDesigner
            username={username.trim().toLowerCase()}
            initial={initial}
            isAdmin
            loggedIn
            onSaveDesign={handleSaveDesign}
            onSaved={handleSaved}
            saveLabel={editId ? "Save changes" : "Save prepared card"}
            hidePricing
          />
        ) : null}
      </div>
    </AdminShell>
  );
}

export default function PreparedCardDesignPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center">
          <Loader2 className="size-8 animate-spin text-gold" aria-hidden="true" />
        </div>
      }
    >
      <PreparedCardDesign />
    </Suspense>
  );
}
