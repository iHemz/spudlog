import { describe, expect, it } from "vitest";
import { checkPlan, checkSections, type SectionInput } from "./wellSetup";

const section = (over: Partial<SectionInput>): SectionInput => ({
  sizeIn: 12.25,
  plannedStartFt: 0,
  plannedEndFt: 3000,
  casingSizeIn: 9.625,
  plannedDays: 5,
  ...over,
});

describe("checkSections", () => {
  it("accepts continuous, shrinking sections that stop at TD", () => {
    expect(
      checkSections(
        [section({}), section({ sizeIn: 8.5, plannedStartFt: 3000, plannedEndFt: 8000, casingSizeIn: null })],
        8000,
      ),
    ).toEqual([]);
  });

  it("reads sections in depth order, whatever order they were typed", () => {
    expect(
      checkSections(
        [section({ sizeIn: 8.5, plannedStartFt: 3000, plannedEndFt: 8000, casingSizeIn: 7 }), section({})],
        8000,
      ),
    ).toEqual([]);
  });

  it("needs at least one section", () => {
    expect(checkSections([], 8000)).toEqual(["Add at least one hole section."]);
  });

  it("reports overlaps, gaps, growing sizes and depth past TD", () => {
    const overlap = checkSections([section({}), section({ sizeIn: 8.5, plannedStartFt: 2500, plannedEndFt: 5000, casingSizeIn: 7 })], 8000);
    expect(overlap.join()).toMatch(/inside section 1/);

    const gap = checkSections([section({}), section({ sizeIn: 8.5, plannedStartFt: 3200, plannedEndFt: 5000, casingSizeIn: 7 })], 8000);
    expect(gap.join()).toMatch(/gap after 3000/);

    const bigger = checkSections([section({}), section({ sizeIn: 17.5, plannedStartFt: 3000, plannedEndFt: 5000, casingSizeIn: 13.375 })], 8000);
    expect(bigger.join()).toMatch(/smaller than the one above/);

    expect(checkSections([section({ plannedEndFt: 9000 })], 8000).join()).toMatch(/below the planned TD/);
  });

  it("checks each section on its own", () => {
    const errors = checkSections([section({ plannedEndFt: 0, casingSizeIn: 13.375 })], 8000);
    expect(errors).toEqual([
      "Section 1: the bottom depth must be deeper than the top.",
      "Section 1: casing must be smaller than the hole it goes in.",
    ]);
  });
});

describe("checkPlan", () => {
  it("needs a start and an end", () => {
    expect(checkPlan([{ day: 0, plannedDepthFt: 0 }], 8000)).toHaveLength(1);
  });

  it("refuses a plan deeper than TD and accepts one that stops at it", () => {
    const plan = [
      { day: 0, plannedDepthFt: 0 },
      { day: 20, plannedDepthFt: 8000 },
    ];
    expect(checkPlan(plan, 8000)).toEqual([]);
    expect(checkPlan(plan, 7500).join()).toMatch(/deeper than the planned TD/);
  });
});
