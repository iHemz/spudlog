import { describe, expect, it } from "vitest";
import { canWriteCosts, canWriteDrilling, isRole, ROLES } from "./roles";

describe("roles", () => {
  it("lets admins and engineers write drilling data, not cost users or viewers", () => {
    expect(ROLES.filter(canWriteDrilling)).toEqual(["admin", "engineer"]);
  });

  it("lets admins, engineers and cost users write costs, not viewers", () => {
    expect(ROLES.filter(canWriteCosts)).toEqual(["admin", "engineer", "cost"]);
  });

  it("knows the roles the database knows", () => {
    expect(isRole("cost")).toBe(true);
    expect(isRole("owner")).toBe(false);
  });
});
