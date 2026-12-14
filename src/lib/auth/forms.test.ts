import { describe, expect, it } from "vitest";
import { companySchema, parseForm, signInSchema, signUpSchema } from "./forms";

const form = (fields: Record<string, string>) => {
  const fd = new FormData();
  Object.entries(fields).forEach(([k, v]) => fd.set(k, v));
  return fd;
};

describe("auth forms", () => {
  it("normalises the email", () => {
    const parsed = parseForm(signInSchema, form({ email: "  Victor@Rig.COM ", password: "x" }));
    expect(parsed).toEqual({ ok: true, data: { email: "victor@rig.com", password: "x" } });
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
