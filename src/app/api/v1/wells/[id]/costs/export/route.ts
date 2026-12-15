import * as XLSX from "xlsx";
import { findMember } from "@/lib/auth/session";
import { costExportFileName, costWorkbook } from "@/lib/wells/costWorkbook";
import { listVendors, loadAfe, loadContracts, loadCostLines } from "@/lib/wells/costs";
import { loadWell } from "@/lib/wells/queries";

/**
 * GET /api/v1/wells/{id}/costs/export: the well's costs as an .xlsx workbook
 * (summary, by bucket, cost lines, contracts, cash plan, ticket check).
 * 401 signed out, 403 without a company, 404 when the well isn't visible.
 */
export async function GET(_request: Request, { params }: RouteContext<"/api/v1/wells/[id]/costs/export">) {
  const found = await findMember();
  if (found.state === "signed-out") return Response.json({ error: "Sign in to export." }, { status: 401 });
  if (found.state === "no-company") return Response.json({ error: "Set up your company first." }, { status: 403 });

  const { id } = await params;
  const [well, afe, vendors, contracts, lines] = await Promise.all([loadWell(id), loadAfe(id), listVendors(), loadContracts(id), loadCostLines(id)]);
  if (!well) return Response.json({ error: "Well not found." }, { status: 404 });

  const wb = costWorkbook({ well, afe, vendors, contracts, lines }, found.member.company.name);
  const bytes: Buffer = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
  const name = costExportFileName(well.well.name, new Date().toISOString().slice(0, 10));
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${name}"; filename*=UTF-8''${encodeURIComponent(name)}`,
      "Cache-Control": "private, no-store",
    },
  });
}
