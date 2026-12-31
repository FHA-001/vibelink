"use client";

import { useCallback, useEffect, useState } from "react";
import { Bell, BellOff, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { sendAdminJson } from "@/lib/auth";
import { cn } from "@/lib/utils";

// Same glass surface as the rest of the admin overview.
const glass =
  "border border-white/55 bg-white/55 shadow-lg shadow-[#182D3A]/10 backdrop-blur-xl dark:border-white/10 dark:bg-white/5 dark:shadow-black/30";

type AlertState =
  | "checking"
  | "unsupported"
  | "ios-not-installed"
  | "missing-key"
  | "blocked"
  | "off"
  | "on";

const VAPID_PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i++) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function isIos(): boolean {
  return (
    /iphone|ipad|ipod/i.test(window.navigator.userAgent) ||
    // iPadOS reports as Macintosh but has touch points.
    (window.navigator.platform === "MacIntel" && window.navigator.maxTouchPoints > 1)
  );
}

function isStandalone(): boolean {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (window.navigator as { standalone?: boolean }).standalone === true
  );
}

export function OrderAlertsCard() {
  const [state, setState] = useState<AlertState>("checking");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async (): Promise<AlertState> => {
      // iOS only allows Web Push from an installed home-screen app,
      // and PushManager may not even exist in the Safari tab - check
      // this first so iPhone admins get the install steps, not
      // "unsupported".
      if (isIos() && !isStandalone()) return "ios-not-installed";
      if (
        !("serviceWorker" in navigator) ||
        !("PushManager" in window) ||
        !("Notification" in window)
      ) {
        return "unsupported";
      }
      if (!VAPID_PUBLIC_KEY) return "missing-key";
      if (Notification.permission === "denied") return "blocked";
      try {
        const registration = await navigator.serviceWorker.ready;
        const subscription = await registration.pushManager.getSubscription();
        return subscription ? "on" : "off";
      } catch {
        return "unsupported";
      }
    })().then((next) => {
      if (!cancelled) setState(next);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const turnOn = useCallback(async () => {
    if (!VAPID_PUBLIC_KEY) return;
    setBusy(true);
    setMessage(null);
    try {
      // Permission is only ever requested from this tap.
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setState(permission === "denied" ? "blocked" : "off");
        if (permission !== "denied") {
          setMessage("Notification permission was not granted.");
        }
        return;
      }
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY) as BufferSource,
      });
      const result = await sendAdminJson(
        "/api/admin/push",
        "POST",
        subscription.toJSON(),
      );
      if (!result.ok) {
        // Do not leave a live browser subscription the server
        // never saved - it would look on but never receive.
        await subscription.unsubscribe().catch(() => false);
        setMessage("Could not turn on order alerts. Please try again.");
        return;
      }
      setState("on");
      setMessage("Order alerts are on for this device.");
    } catch {
      setMessage("Could not turn on order alerts on this device.");
    } finally {
      setBusy(false);
    }
  }, []);

  const turnOff = useCallback(async () => {
    setBusy(true);
    setMessage(null);
    try {
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.getSubscription();
      if (subscription) {
        await sendAdminJson("/api/admin/push", "DELETE", {
          endpoint: subscription.endpoint,
        });
        await subscription.unsubscribe();
      }
      setState("off");
      setMessage("Order alerts are off for this device.");
    } catch {
      setMessage("Could not turn off order alerts. Please try again.");
    } finally {
      setBusy(false);
    }
  }, []);

  const sendTest = useCallback(async () => {
    setBusy(true);
    setMessage(null);
    try {
      const result = await sendAdminJson("/api/admin/push/test", "POST", {});
      const data = result.data as { reached?: number; configured?: boolean } | undefined;
      if (!result.ok) {
        setMessage("Could not send a test alert. Please try again.");
      } else if (data?.configured === false) {
        setMessage("Push is not configured on the server yet (VAPID keys missing).");
      } else if ((data?.reached ?? 0) > 0) {
        setMessage("Test alert sent - check this device's notifications.");
      } else {
        setMessage("No live subscription found for your account on this device.");
      }
    } catch {
      setMessage("Could not send a test alert. Please try again.");
    } finally {
      setBusy(false);
    }
  }, []);

  return (
    <section className={cn(glass, "rounded-3xl p-5")} aria-label="Order alerts">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 font-heading text-base font-semibold">
            {state === "on" ? (
              <Bell aria-hidden="true" className="h-5 w-5 text-[#1E7A63]" />
            ) : (
              <BellOff aria-hidden="true" className="h-5 w-5 text-muted-foreground" />
            )}
            Order alerts
          </h2>
          <p className="mt-1 max-w-md text-sm text-muted-foreground">
            {state === "checking" && "Checking this device..."}
            {state === "on" &&
              "On for this device. You will get a notification when an order is placed or a receipt is uploaded."}
            {state === "off" &&
              "Get a notification on this device when an order is placed or a receipt is uploaded."}
            {state === "blocked" &&
              "Notifications are blocked for VibeLink in this browser. Allow them in the browser or device settings, then come back here."}
            {state === "unsupported" &&
              "This browser does not support push notifications. Try Chrome on Android or a desktop browser."}
            {state === "ios-not-installed" &&
              "On iPhone/iPad, alerts only work from the installed app: tap Share, then Add to Home Screen, open VibeLink Admin from your home screen and turn alerts on there."}
            {state === "missing-key" &&
              "Push is not configured yet (NEXT_PUBLIC_VAPID_PUBLIC_KEY is missing). Set the VAPID keys, then reload this page."}
          </p>
          {message && (
            <p role="status" className="mt-2 text-sm font-medium">
              {message}
            </p>
          )}
        </div>
        {(state === "off" || state === "on") && (
          <div className="flex shrink-0 flex-wrap gap-2">
            {state === "off" ? (
              <Button type="button" onClick={turnOn} disabled={busy}>
                <Bell aria-hidden="true" />
                Turn on
              </Button>
            ) : (
              <>
                <Button type="button" variant="outline" onClick={sendTest} disabled={busy}>
                  <Send aria-hidden="true" />
                  Send test
                </Button>
                <Button type="button" variant="outline" onClick={turnOff} disabled={busy}>
                  <BellOff aria-hidden="true" />
                  Turn off
                </Button>
              </>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
