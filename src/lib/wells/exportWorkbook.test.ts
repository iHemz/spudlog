import * as XLSX from "xlsx";
import { describe, expect, it } from "vitest";
import { demoWell } from "@/lib/drilling/demoWell";
import { exportFileName, wellWorkbook } from "./exportWorkbook";

describe("wellWorkbook", () => {
  // Round-trip through real xlsx bytes, as the browser would receive them.
  const bytes = XLSX.write(wellWorkbook(demoWell(), "Demo Drilling Co."), { type: "buffer", bookType: "xlsx" });
  const wb = XLSX.read(bytes);
  const rows = (name: string) => XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[name], { header: 1 });

  it("has one sheet per view of the well", () => {
    expect(wb.SheetNames).toEqual(["Summary", "Daily reports", "Activities", "NPT", "ROP by section", "Plan vs actual"]);
  });

  it("carries the same numbers as the dashboard", () => {
    const summary = Object.fromEntries(rows("Summary").filter((r) => r.length === 2) as [string, unknown][]);
    expect(summary["Well"]).toBe("Demo-7");
    expect(summary["Depth at last report (ft)"]).toBe(6100);
    expect(summary["NPT (h)"]).toBe(20.5);
    expect(summary["Projected finish"]).toBe("2026-12-28");

    const daily = rows("Daily reports");
    expect(daily).toHaveLength(15); // header + 14 reports
    expect(daily[14].slice(0, 4)).toEqual(["2026-12-14", 14, 6100, expect.any(Number)]);
    expect(rows("ROP by section").slice(1).map((r) => r[3] ?? null)).toEqual([34.3, 37.6, 32.4, null]);
  });
});

describe("exportFileName", () => {
  it("keeps the name readable and strips characters that break downloads", () => {
    expect(exportFileName('K-12 "North"/A', "2027-01-20")).toBe("K-12 NorthA daily reports 2027-01-20.xlsx");
    expect(exportFileName("///", "2027-01-20")).toBe("well daily reports 2027-01-20.xlsx");
  });
});
