import type { Metadata } from "next";
import { Suspense } from "react";
import { requireMember } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { formatDate, formatFt } from "@/lib/format";

export const metadata: Metadata = { title: "Wells" };

export default function WellsPage() {
  return (
    <>
      <h1 className="mb-4 text-2xl font-semibold">Wells</h1>
      <Suspense fallback={<p className="text-sm text-slate-500">Loading wells…</p>}>
        <WellsList />
      </Suspense>
    </>
  );
}

async function WellsList() {
  const member = await requireMember();
  const supabase = await createSupabaseServerClient();
  // RLS limits this to the member's company; no company filter needed here.
  const { data: wells, error } = await supabase
    .from("wells")
    .select("id, name, field, rig, status, spud_date, planned_td_ft")
    .order("name");
  if (error) throw new Error(`Could not load wells: ${error.message}`);

  if (!wells.length) {
    return (
      <div className="rounded-lg border border-dashed border-slate-300 bg-white p-8 text-center">
        <p className="font-medium">No wells yet</p>
        <p className="mt-1 text-sm text-slate-500">
          {member.role === "viewer"
            ? "Wells your team sets up will appear here."
            : "Well setup, with the plan pasted from Excel, is coming next."}
        </p>
      </div>
    );
  }

  return (
    <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
      {wells.map((w) => (
        <li key={w.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
          <div>
            <p className="font-medium">{w.name}</p>
            <p className="text-sm text-slate-500">
              {[w.field, w.rig, w.spud_date && `spudded ${formatDate(w.spud_date)}`]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>
          <div className="text-right text-sm">
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs uppercase">{w.status}</span>
            {w.planned_td_ft && (
              <p className="mt-1 text-slate-500">TD {formatFt(Number(w.planned_td_ft))}</p>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}
