import { createClient } from "@supabase/supabase-js";
import webpush from "web-push";

// Server-only Web Push sender for admin order alerts. Staff means
// profiles.is_admin = true; subscriptions live in push_subscriptions
// (service-role only, see supabase/push-subscriptions.sql).
// This module must never throw to its caller: order/receipt routes
// fire it from after() and a push failure must not fail the order.

export type PushPayload = {
  title: string;
  body: string;
  url: string;
  tag: string;
};

export type PushResult = { reached: number; configured: boolean };

function vapidConfig(): { publicKey: string; privateKey: string; subject: string } | null {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT;
  if (!publicKey || !privateKey || !subject) return null;
  return { publicKey, privateKey, subject };
}

export function isPushConfigured(): boolean {
  return vapidConfig() !== null;
}

/**
 * Send a push to every subscribed admin device (or, with userId,
 * only that admin's devices - used by the Send test button so a
 * test does not buzz every staff phone). Returns how many devices
 * the push service accepted. Dead subscriptions (404/410) are
 * deleted so they are not retried forever.
 */
export async function sendPush(
  payload: PushPayload,
  options?: { userId?: string },
): Promise<PushResult> {
  try {
    const vapid = vapidConfig();
    if (!vapid) return { reached: 0, configured: false };

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!supabaseUrl || !serviceKey) return { reached: 0, configured: true };

    webpush.setVapidDetails(vapid.subject, vapid.publicKey, vapid.privateKey);

    const supabase = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    // Staff only: subscriptions belonging to admins.
    const { data: admins, error: adminsError } = await supabase
      .from("profiles")
      .select("id")
      .eq("is_admin", true);
    if (adminsError || !admins || admins.length === 0) {
      return { reached: 0, configured: true };
    }
    let adminIds = admins.map((a) => a.id as string);
    if (options?.userId) {
      adminIds = adminIds.filter((id) => id === options.userId);
      if (adminIds.length === 0) return { reached: 0, configured: true };
    }

    const { data: subscriptions, error: subsError } = await supabase
      .from("push_subscriptions")
      .select("id, endpoint, p256dh, auth")
      .in("user_id", adminIds);
    if (subsError || !subscriptions || subscriptions.length === 0) {
      return { reached: 0, configured: true };
    }

    const body = JSON.stringify(payload);
    let reached = 0;
    const deadIds: string[] = [];

    await Promise.all(
      subscriptions.map(async (sub) => {
        try {
          await webpush.sendNotification(
            {
              endpoint: sub.endpoint as string,
              keys: {
                p256dh: sub.p256dh as string,
                auth: sub.auth as string,
              },
            },
            body,
            { TTL: 3600, urgency: "high" },
          );
          reached += 1;
        } catch (err) {
          const statusCode = (err as { statusCode?: number })?.statusCode;
          if (statusCode === 404 || statusCode === 410) {
            deadIds.push(sub.id as string);
          } else {
            console.error("Push send failed:", statusCode ?? "unknown");
          }
        }
      }),
    );

    if (deadIds.length > 0) {
      await supabase.from("push_subscriptions").delete().in("id", deadIds);
    }

    return { reached, configured: true };
  } catch (err) {
    console.error("Push notification failed:", err instanceof Error ? err.message : err);
    return { reached: 0, configured: isPushConfigured() };
  }
}

/** Test alert to one admin's own devices (the Send test button). */
export async function sendTestNotification(userId: string): Promise<PushResult> {
  return sendPush(
    {
      title: "VibeLink order alerts",
      body: "Test alert - order notifications are working on this device.",
      url: "/admin/orders",
      tag: "order-alerts-test",
    },
    { userId },
  );
}
