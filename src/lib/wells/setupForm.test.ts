import { describe, expect, it } from "vitest";
import { parseWellSetup, toRpcArgs } from "./setupForm";

const fields = {
  name: " K-12 ",
  field: "Kolo Creek",
  rig: "Rig 7",
  spudDate: "2027-01-10",
  plannedTdFt: "8000",
  status: "planned",
};
const sections = [
  { sizeIn: "12.25", plannedStartFt: "0", plannedEndFt: "3000", casingSizeIn: "9.625", plannedDays: "6" },
  { sizeIn: "8.5", plannedStartFt: "3000", plannedEndFt: "8000", casingSizeIn: "", plannedDays: "9" },
];
const plan = "Day\tDepth\n0\t0\n6\t3000\n15\t8000";

describe("parseWellSetup", () => {
  it("turns form strings into typed rows", () => {
    const result = parseWellSetup(fields, sections, plan);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.well).toMatchObject({ name: "K-12", plannedTdFt: 8000 });
    expect(result.data.sections[1]).toEqual({
      sizeIn: 8.5,
      plannedStartFt: 3000,
      plannedEndFt: 8000,
      casingSizeIn: null,
      plannedDays: 9,
    });
    expect(result.data.plan).toHaveLength(3);
  });

  it("lists every field problem at once", () => {
    const result = parseWellSetup({ ...fields, name: "", spudDate: "" }, sections, "0\t0\nx");
    expect(result).toEqual({
      ok: false,
      errors: [
        "Enter the well name.",
        "Enter the spud date (planned or actual).",
        'Line 2: expected "day, depth" but got "x"',
      ],
    });
  });

  it("runs the drilling checks once the fields are valid", () => {
    const result = parseWellSetup({ ...fields, plannedTdFt: "7000" }, sections, plan);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.join(" ")).toMatch(/below the planned TD.*deeper than the planned TD/);
  });
});

describe("toRpcArgs", () => {
  it("uses the column names create_well reads", () => {
    const result = parseWellSetup(fields, sections, plan);
    if (!result.ok) throw new Error("expected valid input");
    const args = toRpcArgs(result.data);
    expect(args.well).toEqual({
      name: "K-12",
      field: "Kolo Creek",
      rig: "Rig 7",
      spud_date: "2027-01-10",
      planned_td_ft: 8000,
      status: "planned",
    });
    expect(args.sections[0]).toEqual({
      size_in: 12.25,
      planned_start_ft: 0,
      planned_end_ft: 3000,
      casing_size_in: 9.625,
      planned_days: 6,
    });
    expect(args.plan[2]).toEqual({ day: 15, planned_depth_ft: 8000 });
  });
});
