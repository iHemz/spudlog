"use client";

import { useEffect, useState } from "react";
import { SW_ERROR } from "./ServiceWorker";

type Facts = {
  supported: boolean;
  registered: string; // the service worker's state, or "none"
  controlling: boolean;
  error: string | null;
  cacheApi: boolean;
  saved: number; // of `urls`
  pagesSaved: number; // any page, the offline page excluded
  scriptsSaved: number;
  cookies: boolean;
  persisted: string;
  homeScreen: boolean;
};

async function gather(urls: string[]): Promise<Facts> {
  const supported = "serviceWorker" in navigator;
  const registration = supported ? await navigator.serviceWorker.getRegistration().catch(() => undefined) : undefined;
  const worker = registration?.active ?? registration?.waiting ?? registration?.installing;
  const cacheApi = "caches" in window;
  let saved = 0;
  let pagesSaved = 0;
  let scriptsSaved = 0;
  if (cacheApi) {
    try {
      const names = await caches.keys();
      for (const name of names) {
        const keys = await (await caches.open(name)).keys();
        if (name.startsWith("pages-")) pagesSaved += keys.filter((k) => !new URL(k.url).pathname.startsWith("/offline")).length;
        if (name.startsWith("static-")) scriptsSaved += keys.length;
      }
      const hits = await Promise.all(urls.map((u) => caches.match(u, { ignoreVary: true })));
      saved = hits.filter(Boolean).length;
    } catch {
      // Storage blocked: counts stay 0.
    }
  }
  let error: string | null = null;
  try {
    error = sessionStorage.getItem(SW_ERROR);
  } catch {
    error = "Website storage is blocked in this browser";
  }
  const persisted = navigator.storage?.persisted
    ? (await navigator.storage.persisted().catch(() => false))
      ? "yes"
      : "no"
    : "unknown";
  return {
    supported,
    registered: worker ? worker.state : "none",
    controlling: supported && navigator.serviceWorker.controller != null,
    error,
    cacheApi,
    saved,
    pagesSaved,
    scriptsSaved,
    cookies: navigator.cookieEnabled,
    persisted,
    homeScreen: window.matchMedia("(display-mode: standalone)").matches,
  };
}

function verdict(f: Facts, total: number): { ok: boolean; text: string } {
  if (!f.supported || !f.cacheApi)
    return { ok: false, text: "This browser can't keep Spudlog for offline use. Private tabs and blocked website data stop it." };
  // The browser's own wording is in the details below; the summary stays plain.
  if (f.error)
    return { ok: false, text: "This browser didn't start the offline helper, so Spudlog won't open here without signal. Open the details for why." };
  if (!f.controlling)
    return { ok: false, text: "The offline helper isn't running on this page yet. Reload once with signal." };
  if (total > 0 && f.saved < total) return { ok: false, text: `Saving wells for offline… ${f.saved} of ${total} pages.` };
  return { ok: true, text: total ? `Ready offline: ${total} page${total === 1 ? "" : "s"} saved on this device.` : "Ready offline." };
}

/** Whether this browser will open Spudlog with no signal, and why not. */
export function OfflineReadiness({ urls }: { urls: string[] }) {
  const [facts, setFacts] = useState<Facts | null>(null);
  const key = urls.join("|");

  useEffect(() => {
    const list = key.split("|").filter(Boolean);
    let stop = false;
    const check = () => gather(list).then((f) => !stop && setFacts(f));
    // Pages are saved a few seconds after this list loads; follow along.
    const first = window.setTimeout(check, 500);
    const timer = window.setInterval(check, 3000);
    const end = window.setTimeout(() => window.clearInterval(timer), 45_000);
    return () => {
      stop = true;
      [first, end].forEach((t) => window.clearTimeout(t));
      window.clearInterval(timer);
    };
  }, [key]);

  if (!facts) return null;
  const total = key ? key.split("|").length : 0;
  const v = verdict(facts, total);
  const rows: [string, string][] = [
    ["Offline helper supported", facts.supported ? "yes" : "no"],
    ["Offline helper state", facts.registered],
    ["Running on this page", facts.controlling ? "yes" : "no"],
    ["Start-up error", facts.error ?? "none"],
    ["Saved pages", String(facts.pagesSaved)],
    ["Saved scripts and styles", String(facts.scriptsSaved)],
    ["Wells' pages saved", `${facts.saved} of ${total}`],
    ["Cookies allowed", facts.cookies ? "yes" : "no"],
    [
      "Storage kept by the browser",
      facts.persisted === "no" && !facts.homeScreen ? "no: add Spudlog to the home screen to keep it" : facts.persisted,
    ],
    ["Opened from the home screen", facts.homeScreen ? "yes" : "no"],
  ];

  return (
    <details className="mt-6 text-sm print:hidden">
      <summary className={`cursor-pointer ${v.ok ? "text-emerald-700" : "text-amber-700"}`}>
        <span aria-hidden>{v.ok ? "✓ " : "! "}</span>
        {v.text}
      </summary>
      <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 rounded-md border border-slate-200 bg-white p-3 text-xs">
        {rows.map(([k, val]) => (
          <div key={k} className="contents">
            <dt className="text-slate-500">{k}</dt>
            <dd className="break-words">{val}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}
