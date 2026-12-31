"use client";

import { useEffect } from "react";

// Registers /sw.js (push handler for admin order alerts) once.
// Harmless for non-admins: the worker only shows notifications for
// subscriptions an admin created from the Order alerts card, and it
// does no fetch caching.
export function ServiceWorkerRegister() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
      // Push simply stays unavailable; never break the page over it.
    });
  }, []);

  return null;
}
