"use client";

import { useState } from "react";

/** Shows a link with Copy, and Share where the phone offers it (WhatsApp, email…). */
export function CopyLink({ url, label = "Invitation link" }: { url: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  const canShare = typeof navigator !== "undefined" && "share" in navigator;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <input
        readOnly
        value={url}
        aria-label={label}
        onFocus={(e) => e.target.select()}
        className="min-w-0 flex-1 rounded-md border border-slate-300 bg-slate-50 px-2 py-1.5 font-mono text-xs"
      />
      <button
        type="button"
        onClick={async () => {
          await navigator.clipboard.writeText(url);
          setCopied(true);
          window.setTimeout(() => setCopied(false), 2000);
        }}
        className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium hover:bg-slate-50"
      >
        {copied ? "Copied" : "Copy"}
      </button>
      {canShare && (
        <button
          type="button"
          onClick={() => navigator.share({ title: "Join Spudlog", url }).catch(() => undefined)}
          className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium hover:bg-slate-50"
        >
          Share
        </button>
      )}
    </div>
  );
}
