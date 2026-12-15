import { describe, expect, it } from "vitest";
import { planStatus } from "./format";

describe("planStatus", () => {
  it("says on plan for zero, minus zero, and anything that rounds to 0.0 days", () => {
    for (const d of [0, -0, 0.04, -0.04]) expect(planStatus(d)).toEqual({ text: "on plan", behind: false });
  });

  it("says behind or ahead, rounded to a tenth of a day", () => {
    expect(planStatus(1.63)).toEqual({ text: "1.6 days behind", behind: true });
    expect(planStatus(-2.5)).toEqual({ text: "2.5 days ahead", behind: false });
    expect(planStatus(0.05)).toEqual({ text: "0.1 days behind", behind: true });
  });

  it("uses day for exactly one", () => {
    expect(planStatus(1).text).toBe("1 day behind");
    expect(planStatus(-1.02).text).toBe("1 day ahead");
  });
});
