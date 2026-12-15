import { z } from "zod";
import { findMember } from "@/lib/auth/session";
import { saveTallies, tallySyncItemSchema } from "@/lib/wells/saveTally";

const bodySchema = z.object({
  tallies: z.array(tallySyncItemSchema).min(1).max(20),
});

/**
 * POST /api/v1/sync/tallies: the device's outbox of running tallies.
 *
 *   request   { tallies: [{ wellId, clientUpdatedAt, tally }] }
 *   200       { results: [{ id, status, errors? }] }, one per tally in request order:
 *             created, updated, stale (a replay), conflict (a newer edit won),
 *             or rejected (with errors, e.g. the tally has been run)
 *   400       the body itself is malformed
 *   401/403   signed out, or signed in without a company
 *
 * Safe to retry, like /api/v1/sync/reports (ADR-005).
 */
export async function POST(request: Request) {
  const found = await findMember();
  if (found.state === "signed-out")
    return problem(401, "Sign in to sync tallies.");
  if (found.state === "no-company")
    return problem(403, "Set up your company first.");

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return problem(400, "The request body must be JSON.");
  }
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success)
    return problem(
      400,
      parsed.error.issues[0]?.message ?? "Malformed request.",
    );

  const results = await saveTallies(found.member.role, parsed.data.tallies);
  return Response.json({ results });
}

function problem(status: number, detail: string) {
  return Response.json({ error: detail }, { status });
}
