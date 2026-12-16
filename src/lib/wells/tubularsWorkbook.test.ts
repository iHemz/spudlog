import * as XLSX from "xlsx";
import { describe, expect, it } from "vitest";
import { demoItems } from "@/lib/tubulars/demoItems";
import { demoNeeds } from "@/lib/tubulars/demoNeeds";
import { demoLocations, demoMovements } from "@/lib/tubulars/demoStock";
import { demoTally } from "@/lib/tubulars/demoTally";
import {
  stockExportFileName,
  stockWorkbook,
  tallyExportFileName,
  tallyWorkbook,
} from "./tubularsWorkbook";

const read = (wb: XLSX.WorkBook) => {
  const back = XLSX.read(XLSX.write(wb, { type: "buffer", bookType: "xlsx" }));
  return {
    names: back.SheetNames,
    rows: (name: string) =>
      XLSX.utils.sheet_to_json<unknown[]>(back.Sheets[name], { header: 1 }),
  };
};
const wells = [{ id: "00000000-0000-4000-8000-000000000001", name: "Demo-7" }];

describe("stockWorkbook", () => {
  const { names, rows } = read(
    stockWorkbook(
      {
        items: demoItems(),
        locations: demoLocations(),
        movements: demoMovements(),
        needs: demoNeeds(),
        wells,
        sections: [],
      },
      "Demo Drilling Co.",
      "2026-12-16",
    ),
  );

  it("has stock, shortages, needs and the movement log", () => {
    expect(names).toEqual(["Stock", "Shortages", "Needs", "Movements"]);
    expect(rows("Movements")).toHaveLength(demoMovements().length + 1);
  });

  it("carries the screens' numbers", () => {
    expect(
      rows("Stock")
        .find(
          (r) =>
            r[0] === '9-5/8" 47 lb/ft L80 BTC casing, R3' && r[2] === "Demo-7",
        )
        ?.slice(4),
    ).toEqual([149, 6146.2]);
    expect(rows("Shortages").slice(1)).toEqual([
      ['3-1/2" 9.2 lb/ft L80 EUE tubing, R2', 33, "Demo-7 33", 0, 33],
      ['7" 29 lb/ft L80 LTC casing, R3', 218, "Demo-7 218", 210, 8],
    ]);
    // No sections passed: every need reads "Whole well".
    expect(rows("Needs")[3]).toEqual([
      "Demo-7",
      "Whole well",
      '7" 29 lb/ft L80 LTC casing, R3',
      218,
      0,
      0,
      218,
    ]);
  });

  it("names the file after the company", () => {
    expect(stockExportFileName("Demo Drilling Co.", "2026-12-16")).toBe(
      "Demo Drilling Co. pipe stock 2026-12-16.xlsx",
    );
  });
});

describe("tallyWorkbook", () => {
  const { names, rows } = read(
    tallyWorkbook(demoTally(), {
      items: demoItems(),
      wellName: "Demo-7",
      companyName: "Demo Drilling Co.",
    }),
  );

  it("has the summary, every line with its depths, and the checks", () => {
    expect(names).toEqual(["Summary", "Tally", "Checks"]);
    const summary = Object.fromEntries(rows("Summary") as [string, unknown][]);
    expect(summary).toMatchObject({
      "Total length (ft)": 4981.02,
      Joints: 121,
      "Float collar (ft)": 4914.83,
      "Left to run (ft)": 18.98,
    });
    expect(rows("Tally")).toHaveLength(124);
    expect(rows("Tally")[1]).toEqual([
      1,
      "Float shoe",
      "",
      '9-5/8" BTC float shoe',
      1.65,
      1.65,
      4998.35,
      5000,
      "",
    ]);
    expect(
      rows("Checks")
        .slice(1)
        .map((r) => r[0]),
    ).toEqual(["Warning", "Warning"]);
  });

  it("names the file after the well and string", () => {
    expect(tallyExportFileName("Demo-7", '9-5/8" intermediate casing')).toBe(
      "Demo-7 9-5_8 in intermediate casing tally.xlsx",
    );
  });
});
