import { lookahead, nptSummary, planVsActual, ropBySection } from "@/lib/drilling/calc";
import { demoWell } from "@/lib/drilling/demoWell";

/**
 * GET /api/v1/demo/well: the demo well's dashboard numbers as JSON, in the
 * same shape the authenticated /api/v1/wells/{id}/dashboard will return.
 */
export function GET() {
  const { well, sections, plan, reports, activities, nptEvents } = demoWell();
  return Response.json({
    well,
    lookahead: lookahead(well, plan, reports),
    npt: nptSummary(nptEvents, activities, reports.length),
    ropBySection: ropBySection(sections, reports, activities),
    planVsActual: planVsActual(well, plan, reports),
  });
}
