import * as XLSX from "xlsx";
import { describe, expect, it } from "vitest";
import { demoCosts, DEMO_FX_RATE, DEMO_WARN_PCT } from "@/lib/costs/demoCosts";
import { demoWell } from "@/lib/drilling/demoWell";
import { costExportFileName, costWorkbook } from "./costWorkbook";

describe("costWorkbook", () => {
  const c = demoCosts();
  const input = { well: demoWell(), afe: { lines: c.afe, fxRateUsdNgn: DEMO_FX_RATE, overrunWarnPct: DEMO_WARN_PCT }, vendors: c.vendors, contracts: c.contracts, lines: c.lines };
  const wb = XLSX.read(XLSX.write(costWorkbook(input, "Demo Drilling Co."), { type: "buffer", bookType: "xlsx" }));
  const rows = (name: string) => XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[name], { header: 1 });

  it("has one sheet per cost view", () => {
    expect(wb.SheetNames).toEqual(["Summary", "By bucket", "Cost lines", "Contracts", "Cash plan", "Ticket check"]);
  });

  it("carries the same numbers as the screens", () => {
    const summary = Object.fromEntries(rows("Summary").filter((r) => r.length === 2) as [string, unknown][]);
    expect(summary["AFE"]).toBe(2_755_000_000);
    expect(summary["Spent"]).toBe(1_834_359_375);
    expect(summary["Estimated final cost"]).toBe(2_411_859_375);
    expect(summary["Ticket check problems"]).toBe(1);
    expect(rows("By bucket").find((r) => r[0] === "Logistics")?.slice(-2)).toEqual([107.3, "Over budget"]);
    expect(rows("Cost lines")).toHaveLength(c.lines.length + 1);
    expect(rows("Ticket check")[1]).toEqual(["2026-12-04", "Atlas Rig Services", "Problem", expect.stringContaining("4 h was NPT caused by Atlas Rig Services")]);
  });

  it("names the file after the well", () => {
    expect(costExportFileName("Demo-7", "2026-12-15")).toBe("Demo-7 costs 2026-12-15.xlsx");
  });
});
