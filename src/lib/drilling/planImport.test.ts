import { describe, expect, it } from "vitest";
import { parsePlan } from "./planImport";

describe("parsePlan", () => {
  it("reads tab-separated cells pasted from Excel, skipping the header", () => {
    const { points, errors } = parsePlan("Day\tDepth (ft)\n1\t700\n2\t1,200\n");
    expect(errors).toEqual([]);
    expect(points).toEqual([
      { day: 1, plannedDepthFt: 700 },
      { day: 2, plannedDepthFt: 1200 },
    ]);
  });

  it("reads CSV with quoted thousands and Windows line endings", () => {
    const { points } = parsePlan('day,depth\r\n3,"9,500"\r\n1,700\r\n');
    expect(points).toEqual([
      { day: 1, plannedDepthFt: 700 },
      { day: 3, plannedDepthFt: 9500 },
    ]);
  });

  it("reads semicolon-separated CSV from European Excel", () => {
    expect(parsePlan("1;700\n2;1200").points).toHaveLength(2);
  });

  it("reports bad lines, duplicates and depth going backwards", () => {
    const { points, errors } = parsePlan("1,700\n2,abc\n1,800\n3,500");
    expect(points).toHaveLength(2);
    expect(errors).toEqual([
      'Line 2: expected "day, depth" but got "2,abc"',
      "Line 3: day 1 appears twice",
      "Day 3: planned depth 500 ft is shallower than day 1",
    ]);
  });

  it("rejects negative numbers", () => {
    expect(parsePlan("1,-5").errors).toEqual(["Line 1: day and depth cannot be negative"]);
  });
});
