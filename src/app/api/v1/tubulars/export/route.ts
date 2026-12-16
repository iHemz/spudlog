import { findMember } from "@/lib/auth/session";
import {
  listItems,
  listLocations,
  listMovements,
  listNeeds,
  listSections,
  listWellNames,
} from "@/lib/wells/tubulars";
import {
  stockExportFileName,
  stockWorkbook,
  xlsxResponse,
} from "@/lib/wells/tubularsWorkbook";

/**
 * GET /api/v1/tubulars/export: the company's pipe as an .xlsx workbook
 * (stock by location, shortages, needs by well, the movement log).
 * 401 signed out, 403 without a company.
 */
export async function GET() {
  const found = await findMember();
  if (found.state === "signed-out")
    return Response.json({ error: "Sign in to export." }, { status: 401 });
  if (found.state === "no-company")
    return Response.json(
      { error: "Set up your company first." },
      { status: 403 },
    );
  const [items, locations, movements, needs, wells, sections] =
    await Promise.all([
      listItems(),
      listLocations(),
      listMovements(),
      listNeeds(),
      listWellNames(),
      listSections(),
    ]);
  const today = new Date().toISOString().slice(0, 10);
  const company = found.member.company.name;
  return xlsxResponse(
    stockWorkbook(
      { items, locations, movements, needs, wells, sections },
      company,
      today,
    ),
    stockExportFileName(company, today),
  );
}
