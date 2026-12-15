import * as XLSX from "xlsx";
import { demoCostInputs } from "@/lib/costs/demoInputs";
import { costExportFileName, costWorkbook } from "@/lib/wells/costWorkbook";

/** GET /api/v1/demo/costs/export: the demo well's costs as an .xlsx workbook. Public. */
export function GET() {
  const input = demoCostInputs();
  const bytes: Buffer = XLSX.write(costWorkbook(input, "Demo Drilling Co."), { type: "buffer", bookType: "xlsx" });
  const name = costExportFileName(input.well.well.name, input.well.reports.at(-1)?.reportDate ?? "demo");
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${name}"`,
    },
  });
}
