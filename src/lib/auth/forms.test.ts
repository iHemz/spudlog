import { describe, expect, it } from "vitest";
import {
  companySchema,
  inviteSchema,
  joinSchema,
  parseForm,
  signInSchema,
  signUpSchema,
} from "./forms";

const form = (fields: Record<string, string>) => {
  const fd = new FormData();
  Object.entries(fields).forEach(([k, v]) => fd.set(k, v));
  return fd;
};

describe("auth forms", () => {
  it("normalises the email", () => {
    const parsed = parseForm(signInSchema, form({ email: "  Engineer@Rig.COM ", password: "x" }));
    expect(parsed).toEqual({ ok: true, data: { email: "engineer@rig.com", password: "x" } });
  });

  it("returns the first problem as a sentence", () => {
    expect(parseForm(signInSchema, form({ email: "nope", password: "x" }))).toEqual({
      ok: false,
      error: "Enter a valid email address.",
    });
    expect(parseForm(signUpSchema, form({ email: "a@b.co", password: "short" }))).toEqual({
      ok: false,
      error: "Use at least 8 characters.",
    });
  });

  it("requires a company name, the person's name is optional", () => {
    expect(parseForm(companySchema, form({ companyName: " " }))).toEqual({
      ok: false,
      error: "Enter your company's name.",
    });
    expect(parseForm(companySchema, form({ companyName: "Delta E&P" }))).toEqual({
      ok: true,
      data: { companyName: "Delta E&P", fullName: "" },
    });
  });
});

describe("inviteSchema", () => {
  it("normalises the email and defaults the role to engineer", () => {
    expect(inviteSchema.parse({ email: " Carl@Rig.Com " })).toEqual({ email: "carl@rig.com", role: "engineer" });
  });

  it("refuses an unknown role", () => {
    expect(inviteSchema.safeParse({ email: "a@b.co", role: "owner" }).success).toBe(false);
  });
});

describe("joinSchema", () => {
  it("needs a token that is a UUID", () => {
    expect(joinSchema.safeParse({ token: "abc" }).success).toBe(false);
    expect(joinSchema.parse({ token: "8b0e7c2a-1f3d-4c5e-9a7b-6d2e1f0a9b8c" }).fullName).toBe("");
  });
});
