import { describe, expect, it } from "vitest";
import type { HoleSection } from "../drilling/types";
import { afeSummary, bucketFromText, checkAfe, inchesFromText, moneyFromText, parseAfeCsv } from "./afe";

const section = (id: string, sizeIn: number): HoleSection => ({
  id,
  wellId: "w",
  sizeIn,
  plannedStartFt: 0,
  plannedEndFt: 1000,
  casingSizeIn: null,
  plannedDays: 5,
});
const sections = [section("s17", 17.5), section("s12", 12.25), section("s8", 8.5)];

describe("reading AFE cells", () => {
  it("knows buckets by key, label and common sheet wording", () => {
    expect(bucketFromText("Rig")).toBe("rig");
    expect(bucketFromText("casing_tubulars")).toBe("casing_tubulars");
    expect(bucketFromText("Drilling Fluids")).toBe("mud");
    expect(bucketFromText("Cementing")).toBe("cement");
    expect(bucketFromText("Security & Community")).toBe("security_community");
    expect(bucketFromText("Catering")).toBeNull();
  });

  it("reads hole sizes the way the rig writes them", () => {
    expect(inchesFromText("12-1/4")).toBe(12.25);
    expect(inchesFromText('17 1/2"')).toBe(17.5);
    expect(inchesFromText("8.5 in")).toBe(8.5);
    expect(inchesFromText("surface")).toBeNull();
  });

  it("reads amounts with separators and currency signs", () => {
    expect(moneyFromText("₦85,000,000")).toEqual({ amount: 85000000, currency: "NGN" });
    expect(moneyFromText("$450,000.50")).toEqual({ amount: 450000.5, currency: "USD" });
    expect(moneyFromText("1 250 000")).toEqual({ amount: 1250000, currency: null });
    expect(moneyFromText("TBC")).toBeNull();
  });
});

describe("parseAfeCsv", () => {
  it("reads a sheet with a header, sections and currencies", () => {
    const text = "Bucket,Section,Budget,Currency\nRig,,450000,USD\nMud,12-1/4,\"85,000,000\",\nCement,17-1/2,$120000,\n";
    expect(parseAfeCsv(text, sections)).toEqual({
      errors: [],
      lines: [
        { bucket: "rig", sectionId: null, budgetAmount: 450000, currency: "USD" },
        { bucket: "mud", sectionId: "s12", budgetAmount: 85000000, currency: "NGN" },
        { bucket: "cement", sectionId: "s17", budgetAmount: 120000, currency: "USD" },
      ],
    });
  });

  it("reads two columns pasted from Excel with no header", () => {
    const { lines, errors } = parseAfeCsv("Rig\t₦600,000,000\nContingency\t40000000", sections);
    expect(errors).toEqual([]);
    expect(lines.map((l) => [l.bucket, l.budgetAmount, l.currency])).toEqual([
      ["rig", 600000000, "NGN"],
      ["contingency", 40000000, "NGN"],
    ]);
  });

  it("names the row of each mistake and keeps the good rows", () => {
    const { lines, errors } = parseAfeCsv("bucket,section,amount,currency\nCatering,,10,\nMud,26,10,\nRig,,TBC,\nRig,,10,EUR\nMud,,5,", sections);
    expect(errors).toEqual([
      expect.stringMatching(/^Row 2: "Catering" isn't a cost bucket/),
      "Row 3: no 26 hole section on this well.",
      'Row 4: "TBC" isn\'t an amount.',
      "Row 5: currency must be NGN or USD, not EUR.",
    ]);
    expect(lines).toEqual([{ bucket: "mud", sectionId: null, budgetAmount: 5, currency: "NGN" }]);
  });

  it("asks for something to read", () => {
    expect(parseAfeCsv("  \n", sections).errors).toEqual(["Paste at least one budget line."]);
    expect(parseAfeCsv("section,currency\n12-1/4,NGN", sections).errors).toEqual([
      "The header needs a bucket column and an amount column.",
    ]);
  });
});

describe("checkAfe and afeSummary", () => {
  const rig = { bucket: "rig" as const, sectionId: null, budgetAmount: 400000, currency: "USD" as const };
  const mud12 = { bucket: "mud" as const, sectionId: "s12", budgetAmount: 60000000, currency: "NGN" as const };
  const mud8 = { bucket: "mud" as const, sectionId: "s8", budgetAmount: 30000000, currency: "NGN" as const };

  it("needs an exchange rate for USD lines, and no duplicate lines", () => {
    expect(checkAfe([rig, mud12], 1500, sections)).toEqual([]);
    expect(checkAfe([rig], null, sections)).toEqual(["Some lines are in USD: enter the exchange rate (naira per dollar)."]);
    expect(checkAfe([mud12, mud12], null, sections)).toEqual(["Mud (12.25 in) in NGN appears twice; combine them."]);
  });

  it("totals in naira by bucket, summing sections, in bucket order", () => {
    expect(afeSummary([mud12, rig, mud8], 1500)).toEqual({
      totalNgn: 690000000,
      byBucket: [
        { bucket: "rig", ngn: 600000000 },
        { bucket: "mud", ngn: 90000000 },
      ],
    });
  });
});
