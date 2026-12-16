import { demoTubulars } from "@/lib/tubulars/demoTubulars";
import {
  stockExportFileName,
  stockWorkbook,
  xlsxResponse,
} from "@/lib/wells/tubularsWorkbook";

/** GET /api/v1/demo/tubulars/export: the demo company's pipe stock workbook. Public. */
export function GET() {
  const d = demoTubulars();
  const asAt = "2026-12-14";
  return xlsxResponse(
    stockWorkbook(d, "Demo Drilling Co.", asAt),
    stockExportFileName("Demo Drilling Co.", asAt),
    "public, max-age=3600",
  );
}
