/**
 * The device's outbox of daily reports and running tallies (ADR-005), as plain data. Storage
 * (IndexedDB) and the network live in outboxStore.ts; the rules for what a
 * sync result does to each entry live here, where they can be tested.
 */
import type { ReportInput } from "@/lib/drilling/dailyReport";
import type { TallyInput } from "@/lib/tubulars/tally";

export type OutboxState =
  /** Waiting for a connection, or for the next sync attempt. */
  | "pending"
  /** The server refused it; the engineer must open it and fix it. */
  | "rejected"
  /** Someone saved a newer edit; this one was not applied. */
  | "conflict";

interface EntryBase {
  /** The report or tally id, generated on the device; also the storage key. */
  id: string;
  /** Who saved it, so another user on the same device never sends it. */
  userId: string;
  wellId: string;
  wellName: string;
  clientUpdatedAt: string;
  state: OutboxState;
  errors: string[];
}

/** A daily report. Entries saved before tallies existed have no kind. */
export interface ReportEntry extends EntryBase {
  kind?: "report";
  report: ReportInput;
}

export interface TallyEntry extends EntryBase {
  kind: "tally";
  tally: TallyInput;
}

export type OutboxEntry = ReportEntry | TallyEntry;

export const isTally = (e: OutboxEntry): e is TallyEntry => e.kind === "tally";
export const isReport = (e: OutboxEntry): e is ReportEntry => e.kind !== "tally";

export type SyncStatus = "created" | "updated" | "stale" | "conflict" | "rejected";

export interface SyncResult {
  id: string | null;
  status: SyncStatus;
  errors?: string[];
}

export interface SyncPlan {
  /** Saved on the server (or already there): delete from the device. */
  remove: string[];
  /** Keep on the device, flagged for the engineer. */
  flag: OutboxEntry[];
}

/**
 * What to do with each sent entry once the server answers. Results come back
 * in the order the entries were sent. An entry with no matching result stays
 * pending and is sent again next time.
 */
export function planSync(sent: OutboxEntry[], results: SyncResult[]): SyncPlan {
  const plan: SyncPlan = { remove: [], flag: [] };
  sent.forEach((entry, i) => {
    const result = results[i];
    if (!result || (result.id !== null && result.id !== entry.id)) return;
    switch (result.status) {
      case "created":
      case "updated":
      case "stale":
        plan.remove.push(entry.id);
        break;
      case "conflict":
        plan.flag.push({
          ...entry,
          state: "conflict",
          errors: [`Someone saved a newer version of this ${isTally(entry) ? "tally" : "report"}, so this edit was not applied.`],
        });
        break;
      case "rejected":
        plan.flag.push({ ...entry, state: "rejected", errors: result.errors ?? [] });
        break;
    }
  });
  return plan;
}

/** Entries this user can send now: pending ones, oldest edit first. */
export function sendable(entries: OutboxEntry[], userId: string): OutboxEntry[] {
  return entries
    .filter((e) => e.userId === userId && e.state === "pending")
    .sort((a, b) => a.clientUpdatedAt.localeCompare(b.clientUpdatedAt));
}
