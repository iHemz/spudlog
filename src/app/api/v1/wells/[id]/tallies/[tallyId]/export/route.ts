import { findMember } from "@/lib/auth/session";
import { loadWell } from "@/lib/wells/queries";
import { listItems, listTallies } from "@/lib/wells/tubulars";
import {
  tallyExportFileName,
  tallyWorkbook,
  xlsxResponse,
} from "@/lib/wells/tubularsWorkbook";

/**
 * GET /api/v1/wells/{id}/tallies/{tallyId}/export: one saved running tally as
 * an .xlsx workbook (summary, every line with its depths, the checks).
 * 401 signed out, 403 without a company, 404 when the well or tally isn't visible.
 */
export async function GET(
  _request: Request,
  { params }: RouteContext<"/api/v1/wells/[id]/tallies/[tallyId]/export">,
) {
  const found = await findMember();
  if (found.state === "signed-out")
    return Response.json({ error: "Sign in to export." }, { status: 401 });
  if (found.state === "no-company")
    return Response.json(
      { error: "Set up your company first." },
      { status: 403 },
    );
  const { id, tallyId } = await params;
  const [well, tallies, items] = await Promise.all([
    loadWell(id),
    listTallies(id),
    listItems(),
  ]);
  const tally = tallies.find((t) => t.id === tallyId);
  if (!well || !tally)
    return Response.json({ error: "Tally not found." }, { status: 404 });
  return xlsxResponse(
    tallyWorkbook(tally, {
      items,
      wellName: well.well.name,
      companyName: found.member.company.name,
    }),
    tallyExportFileName(well.well.name, tally.stringName),
  );
}
