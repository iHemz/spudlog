import { describe, expect, it } from "vitest";
import { HOME_AFTER_SIGN_IN, isProtectedPath, safeNextPath } from "./redirects";

describe("isProtectedPath", () => {
  it("guards the app and leaves public pages open", () => {
    expect(isProtectedPath("/wells")).toBe(true);
    expect(isProtectedPath("/wells/abc/reports")).toBe(true);
    expect(isProtectedPath("/onboarding")).toBe(true);
    expect(isProtectedPath("/tubulars")).toBe(true);
    expect(isProtectedPath("/tubulars/needs")).toBe(true);
    expect(isProtectedPath("/")).toBe(false);
    expect(isProtectedPath("/demo")).toBe(false);
    expect(isProtectedPath("/login")).toBe(false);
    expect(isProtectedPath("/wellsite-blog")).toBe(false);
  });
});

describe("safeNextPath", () => {
  it("keeps same-site paths", () => {
    expect(safeNextPath("/wells/abc?tab=npt")).toBe("/wells/abc?tab=npt");
  });

  it("refuses anything that could leave the site", () => {
    for (const bad of [null, undefined, "", "https://evil.example", "//evil.example", "/\\evil.example", "wells"]) {
      expect(safeNextPath(bad)).toBe(HOME_AFTER_SIGN_IN);
    }
  });
});
