"use client";

import { useEffect } from "react";

/**
 * With no signal, an in-app link loads the whole page instead of fetching
 * it in the background, so the service worker answers with the copy saved on
 * the phone. (A background fetch fails offline, and iPhone Safari then shows
 * an error instead of falling back to a full load.)
 */
export function OfflineLinks() {
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (navigator.onLine || event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = (event.target as Element | null)?.closest?.("a[href]");
      if (!(link instanceof HTMLAnchorElement)) return;
      if (link.target && link.target !== "_self") return;
      if (link.hasAttribute("download")) return;
      const url = new URL(link.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      // Same page, different #section: let the browser scroll.
      if (url.pathname === window.location.pathname && url.search === window.location.search && url.hash) return;

      // Runs before Next's own link handler (capture phase on window).
      event.preventDefault();
      event.stopPropagation();
      window.location.assign(url.href);
    };
    window.addEventListener("click", onClick, { capture: true });
    return () => window.removeEventListener("click", onClick, { capture: true });
  }, []);
  return null;
}
