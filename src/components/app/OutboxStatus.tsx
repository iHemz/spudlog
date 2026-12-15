"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { isTally, type OutboxEntry } from "@/lib/offline/outbox";
import { OUTBOX_EVENT, listOutbox, removeFromOutbox, syncOutbox } from "@/lib/offline/outboxStore";

const RETRY_MS = 60_000;

function subscribeOnline(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

/**
 * Header badge for reports saved on this device but not yet on the server.
 * Sends them when the app opens, when the connection returns, when the tab
 * comes back into view, and every minute while anything is waiting.
 */
export function OutboxStatus({ userId }: { userId: string }) {
  const router = useRouter();
  const [entries, setEntries] = useState<OutboxEntry[]>([]);
  const online = useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true);
  const [syncing, setSyncing] = useState(false);
  const [open, setOpen] = useState(false);

  const refresh = useCallback(async () => {
    try {
      setEntries((await listOutbox()).filter((e) => e.userId === userId));
    } catch {
      setEntries([]);
    }
  }, [userId]);

  const sync = useCallback(async () => {
    if (!navigator.onLine) return;
    setSyncing(true);
    try {
      const run = await syncOutbox(userId);
      const saved = run.kind === "done" && [...run.results.values()].some((r) => r.status !== "rejected");
      if (saved) router.refresh(); // dashboards now include the new reports
    } finally {
      setSyncing(false);
      await refresh();
    }
  }, [userId, refresh, router]);

  useEffect(() => {
    // First look and send, just after mount.
    const first = window.setTimeout(() => void refresh().then(sync), 0);
    const goOnline = () => void sync();
    const onVisible = () => document.visibilityState === "visible" && void sync();
    const onChange = () => void refresh();
    window.addEventListener("online", goOnline);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener(OUTBOX_EVENT, onChange);
    return () => {
      window.clearTimeout(first);
      window.removeEventListener("online", goOnline);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener(OUTBOX_EVENT, onChange);
    };
  }, [refresh, sync]);

  const waiting = entries.filter((e) => e.state === "pending");
  const flagged = entries.filter((e) => e.state !== "pending");

  useEffect(() => {
    if (!waiting.length) return;
    const timer = window.setInterval(() => void sync(), RETRY_MS);
    return () => window.clearInterval(timer);
  }, [waiting.length, sync]);

  if (!entries.length) {
    return online ? null : <Pill tone="slate">Offline</Pill>;
  }

  const tone = flagged.length ? "red" : "amber";
  const text = [
    !online && "Offline",
    waiting.length && `${waiting.length} waiting to sync`,
    flagged.length && `${flagged.length} need${flagged.length === 1 ? "s" : ""} attention`,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="block">
        <Pill tone={tone}>{syncing ? "Syncing…" : text}</Pill>
      </button>
      {open && (
        <div className="absolute right-0 z-10 mt-2 w-80 max-w-[90vw] rounded-lg border border-slate-200 bg-white p-3 text-sm shadow-lg">
          <p className="mb-2 font-medium">Saved on this device</p>
          <ul className="space-y-2">
            {entries.map((e) => (
              <li key={e.id} className="rounded-md border border-slate-100 p-2">
                <Link
                  href={isTally(e) ? `/wells/${e.wellId}/tally?id=${e.id}` : `/wells/${e.wellId}/report?date=${e.report.reportDate}`}
                  onClick={() => setOpen(false)}
                  className="font-medium underline"
                >
                  {e.wellName} · {isTally(e) ? `Tally: ${e.tally.stringName || "unnamed string"}` : e.report.reportDate}
                </Link>
                <p className="text-xs text-slate-500">
                  {e.state === "pending" ? "Waiting to sync" : e.state === "conflict" ? "Conflict" : "Refused by the server"}
                </p>
                {e.errors.map((err) => (
                  <p key={err} className="mt-1 text-xs text-red-700">{err}</p>
                ))}
                {e.state !== "pending" && (
                  <button
                    type="button"
                    onClick={() => void removeFromOutbox(e.id)}
                    className="mt-1 text-xs text-slate-500 underline hover:text-red-700"
                  >
                    Discard this copy
                  </button>
                )}
              </li>
            ))}
          </ul>
          {waiting.length > 0 && online && (
            <button
              type="button"
              onClick={() => void sync()}
              disabled={syncing}
              className="mt-3 w-full rounded-md border border-slate-300 px-3 py-1.5 font-medium hover:bg-slate-50 disabled:opacity-60"
            >
              {syncing ? "Syncing…" : "Sync now"}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function Pill({ tone, children }: { tone: "slate" | "amber" | "red"; children: React.ReactNode }) {
  const colours = {
    slate: "bg-slate-200 text-slate-800",
    amber: "bg-amber-100 text-amber-900",
    red: "bg-red-100 text-red-800",
  }[tone];
  return <span className={`rounded-full px-3 py-1 text-xs font-medium ${colours}`}>{children}</span>;
}
