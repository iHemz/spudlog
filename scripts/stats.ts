/**
 * Pilot usage, from the reports already stored: per company, per well, are
 * DDRs filed every day, by whom, and how many waited offline before syncing.
 *
 *   pnpm db:stats                 # every company except the demo one
 *   pnpm db:stats Matrix          # companies whose name contains "Matrix"
 *
 * Reads only. Needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY, like the
 * seed script; the output names users, so keep it on your machine.
 */
import { existsSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { companyUsage, OFFLINE_MINUTES, type UsageReport } from "../src/lib/usage/pilotStats";

for (const file of [".env.local", ".env"]) {
  if (existsSync(file)) process.loadEnvFile(file);
}
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !serviceKey) {
  console.error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY in .env.local or .env");
  process.exit(1);
}
const db = createClient(url, serviceKey, { auth: { persistSession: false } });
const DEMO_COMPANY = "00000000-0000-4000-8000-00000000c0de";
const filter = process.argv[2]?.toLowerCase();

// The report day is the operator's; the field is in Nigeria.
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(new Date());

async function all<T>(table: string, select: string): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from(table).select(select).range(from, from + 999);
    if (error) throw new Error(`${table}: ${error.message}`);
    rows.push(...(data as T[]));
    if (data.length < 1000) return rows;
  }
}

async function emails(): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  for (let page = 1; ; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw new Error(error.message);
    data.users.forEach((u) => out.set(u.id, u.email ?? u.id));
    if (data.users.length < 200) return out;
  }
}

type Row = {
  id: string;
  company_id: string;
  well_id: string;
  report_date: string;
  created_by: string | null;
  client_updated_at: string;
  synced_at: string;
  report_activities: { hours: number; code: string }[];
};

const pct = (n: number, of: number) => (of ? `${Math.round((100 * n) / of)}%` : "–");

async function main() {
  const [companies, profiles, wells, reports, mail] = await Promise.all([
    all<{ id: string; name: string; created_at: string }>("companies", "id, name, created_at"),
    all<{ id: string; company_id: string; full_name: string; role: string }>("profiles", "id, company_id, full_name, role"),
    all<{ id: string; name: string }>("wells", "id, name"),
    all<Row>(
      "daily_reports",
      "id, company_id, well_id, report_date, created_by, client_updated_at, synced_at, report_activities (hours, code)",
    ),
    emails(),
  ]);
  const wellName = new Map(wells.map((w) => [w.id, w.name]));
  const person = (id: string | null) => {
    if (!id) return "(deleted user)";
    const p = profiles.find((x) => x.id === id);
    return p?.full_name || mail.get(id) || id;
  };

  const chosen = companies
    .filter((c) => (filter ? c.name.toLowerCase().includes(filter) : c.id !== DEMO_COMPANY))
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
  console.log(`Spudlog usage on ${today} (Lagos)\n`);
  if (!chosen.length) console.log("No matching companies.");

  for (const c of chosen) {
    const members = profiles.filter((p) => p.company_id === c.id);
    const rows: UsageReport[] = reports
      .filter((r) => r.company_id === c.id)
      .map((r) => ({
        wellId: r.well_id,
        reportDate: r.report_date,
        createdBy: r.created_by,
        clientUpdatedAt: r.client_updated_at,
        syncedAt: r.synced_at,
        activityHours: r.report_activities.reduce((s, a) => s + Number(a.hours), 0),
        hasNpt: r.report_activities.some((a) => a.code === "npt"),
      }));
    const u = companyUsage(rows, today);

    console.log(`■ ${c.name}  (since ${c.created_at.slice(0, 10)})`);
    console.log(`  Members: ${members.map((m) => `${person(m.id)} [${m.role}]`).join(", ") || "none"}`);
    if (!u.reports) {
      console.log("  No reports yet.\n");
      continue;
    }
    for (const w of u.wells) {
      const lag = w.daysSinceLast === 0 ? "up to date" : `last report ${w.daysSinceLast} day(s) ago`;
      console.log(
        `  ${wellName.get(w.wellId) ?? w.wellId}: ${w.daysFiled} of ${w.daysExpected} days filed ` +
          `(${pct(w.daysFiled, w.daysExpected)}), ${w.firstDate} to ${w.lastDate}, ${lag}`,
      );
      for (const g of w.gaps) console.log(`    gap: ${g.from}${g.days > 1 ? ` to ${g.to}` : ""} (${g.days} day${g.days > 1 ? "s" : ""})`);
    }
    console.log(`  Filed by: ${[...u.byUser].map(([id, n]) => `${person(id)} ${n}`).join(", ")}`);
    console.log(
      `  ${u.reports} report${u.reports === 1 ? "" : "s"}: ${pct(u.complete24h, u.reports)} add up to 24 h, ${pct(u.withNpt, u.reports)} log NPT, ` +
        `${u.heldOffline} waited offline (synced over ${OFFLINE_MINUTES} min after the last edit)\n`,
    );
  }
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
