/**
 * How a company is using Spudlog, from rows already stored: is a DDR filed
 * for every day, by whom, and how many waited on a phone before syncing.
 * Pure: the db:stats script fetches the rows and prints the result.
 */

export type UsageReport = {
  wellId: string;
  reportDate: string; // YYYY-MM-DD
  createdBy: string | null;
  clientUpdatedAt: string; // ISO timestamp, edited on the device
  syncedAt: string; // ISO timestamp, reached the server
  activityHours: number; // sum of its lines
  hasNpt: boolean;
};

export type WellUsage = {
  wellId: string;
  firstDate: string;
  lastDate: string;
  /** Days from the first report to `today` (or the last report, if later), inclusive. */
  daysExpected: number;
  daysFiled: number;
  /** Runs of days with no report, inside that window. */
  gaps: { from: string; to: string; days: number }[];
  /** Days since the last report; 0 when today's (or a later) day is filed. */
  daysSinceLast: number;
};

export type CompanyUsage = {
  reports: number;
  wells: WellUsage[];
  /** Reports per user id (null: user since deleted). */
  byUser: Map<string | null, number>;
  /** Reports that reached the server more than OFFLINE_MINUTES after the last edit. */
  heldOffline: number;
  /** Reports whose lines add up to 24 h. */
  complete24h: number;
  withNpt: number;
};

/** A report that took longer than this to reach the server was saved with no signal. */
export const OFFLINE_MINUTES = 10;

const DAY = 86_400_000;
const toDay = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
const fromDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);

function wellUsage(wellId: string, dates: string[], today: string): WellUsage {
  const sorted = [...new Set(dates)].sort();
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  const end = Math.max(toDay(today), toDay(last));
  const filed = new Set(sorted);

  const gaps: WellUsage["gaps"] = [];
  let gapStart: number | null = null;
  for (let d = toDay(first); d <= end + DAY; d += DAY) {
    const missing = d <= end && !filed.has(fromDay(d));
    if (missing && gapStart === null) gapStart = d;
    if (!missing && gapStart !== null) {
      gaps.push({ from: fromDay(gapStart), to: fromDay(d - DAY), days: (d - gapStart) / DAY });
      gapStart = null;
    }
  }

  return {
    wellId,
    firstDate: first,
    lastDate: last,
    daysExpected: (end - toDay(first)) / DAY + 1,
    daysFiled: sorted.length,
    gaps,
    daysSinceLast: Math.max(0, (toDay(today) - toDay(last)) / DAY),
  };
}

export function companyUsage(reports: UsageReport[], today: string): CompanyUsage {
  const byWell = new Map<string, string[]>();
  const byUser = new Map<string | null, number>();
  let heldOffline = 0;
  let complete24h = 0;
  let withNpt = 0;

  for (const r of reports) {
    byWell.set(r.wellId, [...(byWell.get(r.wellId) ?? []), r.reportDate]);
    byUser.set(r.createdBy, (byUser.get(r.createdBy) ?? 0) + 1);
    if (Date.parse(r.syncedAt) - Date.parse(r.clientUpdatedAt) > OFFLINE_MINUTES * 60_000) heldOffline++;
    if (Math.abs(r.activityHours - 24) < 0.01) complete24h++;
    if (r.hasNpt) withNpt++;
  }

  return {
    reports: reports.length,
    wells: [...byWell].map(([id, dates]) => wellUsage(id, dates, today)),
    byUser,
    heldOffline,
    complete24h,
    withNpt,
  };
}
