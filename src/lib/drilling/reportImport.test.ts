import { describe, expect, it } from "vitest";
import { REPORT_CSV_TEMPLATE, parseCsv, parseReportsCsv } from "./reportImport";

let n = 0;
const id = () => `id-${++n}`;

describe("parseCsv", () => {
  it("handles quotes, doubled quotes, CRLF and semicolons", () => {
    expect(parseCsv('a,"b, c","say ""hi"""\r\n1,2,3')).toEqual([
      ["a", "b, c", 'say "hi"'],
      ["1", "2", "3"],
    ]);
    expect(parseCsv("a;b\n1,5;2")).toEqual([
      ["a", "b"],
      ["1,5", "2"],
    ]);
    expect(parseCsv("a\tb\n1\t2")).toEqual([
      ["a", "b"],
      ["1", "2"],
    ]);
  });

  it("keeps an inch mark inside a cell as text", () => {
    expect(parseCsv('item,joints\n9-5/8" 47# L80 BTC,24\n"13-3/8"" casing, R3",6')).toEqual([
      ["item", "joints"],
      ['9-5/8" 47# L80 BTC', "24"],
      ['13-3/8" casing, R3', "6"],
    ]);
  });
});

describe("parseReportsCsv", () => {
  it("reads the template into one report with three lines", () => {
    const { reports, errors } = parseReportsCsv(REPORT_CSV_TEMPLATE, id);
    expect(errors).toEqual([]);
    expect(reports).toHaveLength(1);
    const [r] = reports;
    expect(r).toMatchObject({ reportDate: "2027-01-11", depth0600Ft: 1200, mudWeightPpg: 9.2, bitBha: "17-1/2in PDC", remarks: "Good hole condition" });
    expect(r.lines.map((l) => [l.fromTime, l.toTime, l.code, l.nptCategory, l.vendor])).toEqual([
      ["06:00", "14:00", "drilling", null, ""],
      ["14:00", "16:30", "npt", "equipment", "Atlas Rig Services"],
      ["16:30", "06:00", "tripping", null, ""],
    ]);
  });

  it("groups rows by date, sorts dates, and tidies dates and times", () => {
    const text = [
      "Date,Depth,From,To,Code",
      "12/01/2027,2100,6:00,06:00:00,Drilling",
      "11/01/2027,1200,06:00,06:00,DRILLING",
    ].join("\n");
    const { reports } = parseReportsCsv(text, id);
    expect(reports.map((r) => [r.reportDate, r.depth0600Ft, r.lines[0].fromTime, r.lines[0].toTime])).toEqual([
      ["2027-01-11", 1200, "06:00", "06:00"],
      ["2027-01-12", 2100, "06:00", "06:00"],
    ]);
  });

  it("names the rows it can't read and keeps the rest", () => {
    const text = [
      "date,depth_ft,from,to,code,npt_cause",
      "2027-01-11,1200,06:00,06:00,drilling,",
      "31/02/2027,1,06:00,06:00,drilling,",
      "2027-01-12,1300,06:00,06:00,coffee,",
      "2027-01-13,1400,06:00,06:00,npt,gremlins",
    ].join("\n");
    const { reports, errors } = parseReportsCsv(text, id);
    expect(reports.map((r) => r.reportDate)).toEqual(["2027-01-11"]);
    expect(errors).toHaveLength(3);
    expect(errors[0]).toMatch(/^Row 3: "31\/02\/2027" is not a date/);
    expect(errors[1]).toMatch(/^Row 4: unknown code "coffee"/);
    expect(errors[2]).toMatch(/^Row 5: unknown NPT cause "gremlins"/);
  });

  it("explains a missing column or an empty file", () => {
    expect(parseReportsCsv("date,from,to\n2027-01-11,06:00,06:00", id).errors).toEqual(["Missing column: code."]);
    expect(parseReportsCsv("", id).errors).toHaveLength(1);
  });
});
