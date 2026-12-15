import { connection } from "next/server";
import { pingDatabase } from "@/lib/supabase/health";

/**
 * GET /api/v1/health: 200 when the app can reach its database, 503 if not.
 * Called weekly by .github/workflows/keep-alive.yml, which also keeps the
 * free database from pausing. Returns no data.
 */
export async function GET() {
  await connection(); // never cached: each call must reach the database
  const db = await pingDatabase().catch((e: unknown) => ({ ok: false as const, error: String(e) }));
  return Response.json(
    db.ok ? { status: "ok", database: { ok: true, ms: db.ms } } : { status: "error", database: { ok: false } },
    { status: db.ok ? 200 : 503, headers: { "cache-control": "no-store" } },
  );
}
