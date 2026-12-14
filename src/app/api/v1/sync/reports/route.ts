import { z } from "zod";
import { findMember } from "@/lib/auth/session";
import { saveReports, syncItemSchema } from "@/lib/wells/saveReport";

const bodySchema = z.object({ reports: z.array(syncItemSchema).min(1).max(50) });

/**
 * POST /api/v1/sync/reports: the device's outbox of daily reports.
 *
 *   request   { reports: [{ wellId, clientUpdatedAt, report }] }
 *   200       { results: [{ id, status, errors? }] }, one per report in request order:
 *             created, updated, stale (a replay), conflict (a newer edit won),
 *             or rejected (with errors)
 *   400       the body itself is malformed
 *   401/403   signed out, or signed in without a company
 *
 * Safe to retry: saving the same report again returns "stale", and an older
 * edit never overwrites a newer one (ADR-005).
 */
export async function POST(request: Request) {
  const found = await findMember();
  if (found.state === "signed-out") return problem(401, "Sign in to sync reports.");
  if (found.state === "no-company") return problem(403, "Set up your company first.");

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return problem(400, "The request body must be JSON.");
  }
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) return problem(400, parsed.error.issues[0]?.message ?? "Malformed request.");

  const results = await saveReports(found.member.role, parsed.data.reports);
  return Response.json({ results });
}

function problem(status: number, detail: string) {
  return Response.json({ error: detail }, { status });
}
