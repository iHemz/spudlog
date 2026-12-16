import { demoTubulars } from "@/lib/tubulars/demoTubulars";
import {
  tallyExportFileName,
  tallyWorkbook,
  xlsxResponse,
} from "@/lib/wells/tubularsWorkbook";

/** GET /api/v1/demo/tally/export: the demo well's running tally workbook. Public. */
export function GET() {
  const d = demoTubulars();
  return xlsxResponse(
    tallyWorkbook(d.tally, {
      items: d.items,
      wellName: d.well.name,
      companyName: "Demo Drilling Co.",
    }),
    tallyExportFileName(d.well.name, d.tally.stringName),
    "public, max-age=3600",
  );
}
