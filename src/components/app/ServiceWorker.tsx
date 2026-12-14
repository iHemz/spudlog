"use client";

import { useEffect } from "react";

/**
 * Registers public/sw.js so the app opens with no signal. Production only:
 * in development it would serve stale pages over hot reload.
 */
export function ServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch(() => {
      // No service worker (old browser, private mode): the app still works online.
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
