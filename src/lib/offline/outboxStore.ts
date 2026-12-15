/**
 * The outbox in IndexedDB, and the sync loop that empties it into
 * POST /api/v1/sync/reports and /api/v1/sync/tallies. Browser only.
 *
 * A report is written here before anything is sent, so closing the tab or
 * losing signal after "Save" never loses it. Sending is safe to repeat: the
 * server treats a replay as a no-op.
 */
import { createStore, del, entries as idbEntries, set } from "idb-keyval";
import { isTally, planSync, sendable, type OutboxEntry, type SyncResult } from "./outbox";

export const OUTBOX_EVENT = "spudlog:outbox";
/** Where each kind of entry goes, and how a batch is wrapped. */
const CHANNELS = [
  {
    url: "/api/v1/sync/reports",
    pick: (e: OutboxEntry) => !isTally(e),
    body: (batch: OutboxEntry[]) => ({
      reports: batch.map((e) => ({ wellId: e.wellId, clientUpdatedAt: e.clientUpdatedAt, report: "report" in e ? e.report : null })),
    }),
  },
  {
    url: "/api/v1/sync/tallies",
    pick: isTally,
    body: (batch: OutboxEntry[]) => ({
      tallies: batch.map((e) => ({ wellId: e.wellId, clientUpdatedAt: e.clientUpdatedAt, tally: "tally" in e ? e.tally : null })),
    }),
  },
];
const BATCH = 20;

let store: ReturnType<typeof createStore> | null = null;
const db = () => (store ??= createStore("spudlog", "outbox"));
const changed = () => window.dispatchEvent(new Event(OUTBOX_EVENT));

export async function listOutbox(): Promise<OutboxEntry[]> {
  return (await idbEntries<string, OutboxEntry>(db())).map(([, e]) => e);
}

/** Saves (or replaces) a report or tally on the device, ready to send. */
export async function putInOutbox(entry: OutboxEntry): Promise<void> {
  await set(entry.id, entry, db());
  changed();
}

export async function removeFromOutbox(id: string): Promise<void> {
  await del(id, db());
  changed();
}

export type SyncRun =
  | { kind: "done"; results: Map<string, SyncResult> }
  /** No connection, or the server failed: everything stays pending. */
  | { kind: "offline" }
  /** The session expired: the engineer must sign in again; nothing is lost. */
  | { kind: "signed-out" };

let running: Promise<SyncRun> | null = null;

/** Sends this user's pending reports and tallies. Concurrent calls share one run. */
export function syncOutbox(userId: string): Promise<SyncRun> {
  running ??= run(userId).finally(() => {
    running = null;
  });
  return running;
}

async function run(userId: string): Promise<SyncRun> {
  const results = new Map<string, SyncResult>();
  const all = sendable(await listOutbox(), userId);

  for (const channel of CHANNELS) {
    const queue = all.filter(channel.pick);
    for (let i = 0; i < queue.length; i += BATCH) {
      const batch = queue.slice(i, i + BATCH);
      let response: Response;
      try {
        response = await fetch(channel.url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(channel.body(batch)),
        });
      } catch {
        return { kind: "offline" };
      }
      if (response.status === 401 || response.status === 403) return { kind: "signed-out" };
      if (!response.ok) return { kind: "offline" };

      const { results: answer } = (await response.json()) as { results: SyncResult[] };
      const plan = planSync(batch, answer);
      await Promise.all([
        ...plan.remove.map((id) => del(id, db())),
        ...plan.flag.map((e) => set(e.id, e, db())),
      ]);
      batch.forEach((e, j) => answer[j] && results.set(e.id, answer[j]));
      changed();
    }
  }
  return { kind: "done", results };
}
