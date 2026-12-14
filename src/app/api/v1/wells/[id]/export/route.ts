import * as XLSX from "xlsx";
import { findMember } from "@/lib/auth/session";
import { loadWell } from "@/lib/wells/queries";
import { exportFileName, wellWorkbook } from "@/lib/wells/exportWorkbook";

/**
 * GET /api/v1/wells/{id}/export: the well as an .xlsx workbook (summary,
 * daily reports, activities, NPT, ROP by section, plan vs actual).
 * 401 signed out, 403 without a company, 404 when the well isn't visible.
 */
export async function GET(_request: Request, { params }: RouteContext<"/api/v1/wells/[id]/export">) {
  const found = await findMember();
  if (found.state === "signed-out") return Response.json({ error: "Sign in to export." }, { status: 401 });
  if (found.state === "no-company") return Response.json({ error: "Set up your company first." }, { status: 403 });

  const { id } = await params;
  const data = await loadWell(id);
  if (!data) return Response.json({ error: "Well not found." }, { status: 404 });

  const bytes: Buffer = XLSX.write(wellWorkbook(data, found.member.company.name), { type: "buffer", bookType: "xlsx" });
  const name = exportFileName(data.well.name, new Date().toISOString().slice(0, 10));
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${name}"; filename*=UTF-8''${encodeURIComponent(name)}`,
      "Cache-Control": "private, no-store",
    },
  });
}
