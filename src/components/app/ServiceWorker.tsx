"use client";

import { useEffect } from "react";

/**
 * Registers public/sw.js so the app opens with no signal. Production only:
 * in development it would serve stale pages over hot reload.
 */
/** Where a failed registration's error is kept for this tab. */
export const SW_ERROR = "spudlog:sw-error";

export function ServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker
      .register("/sw.js")
      .then(() => {
        sessionStorage.removeItem(SW_ERROR);
        // Ask the browser not to clear Spudlog's storage (saved pages and
        // reports waiting to send) to free space or after days unused.
        // Chrome grants it to sites in use; Safari mostly to home-screen apps.
        navigator.storage?.persist?.().catch(() => false);
      })
      .catch((error: unknown) => {
        // No service worker (private tab, blocked storage): the app still
        // works online. Kept for the "Ready offline" check to show.
        try {
          sessionStorage.setItem(SW_ERROR, error instanceof Error ? `${error.name}: ${error.message}` : String(error));
        } catch {
          // Storage blocked too.
        }
      });
  }, []);
  return null;
}

/** Asks the service worker to save these pages for offline use, if it's running. */
export function warmPages(urls: string[]) {
  navigator.serviceWorker?.controller?.postMessage({ type: "warm", urls });
}

/** Removes cached pages (they hold company data). Called on sign-out. */
export async function clearCachedPages() {
  navigator.serviceWorker?.controller?.postMessage({ type: "clear-pages" });
  if ("caches" in window) {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith("pages-")).map((k) => caches.delete(k)));
  }
}
