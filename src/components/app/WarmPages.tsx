"use client";

import { useEffect } from "react";
import { warmPages } from "./ServiceWorker";

/** Saves the given pages for offline use once this page has loaded. */
export function WarmPages({ urls }: { urls: string[] }) {
  const key = urls.join("|");
  useEffect(() => {
    const timer = window.setTimeout(() => warmPages(key.split("|").filter(Boolean)), 2000);
    return () => window.clearTimeout(timer);
  }, [key]);
  return null;
}
