import { z } from "zod";

export const MIN_PASSWORD_LENGTH = 8;

const email = z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address."));

export const signInSchema = z.object({
  email,
  password: z.string().min(1, "Enter your password."),
});

export const signUpSchema = z.object({
  email,
  password: z
    .string()
    .min(MIN_PASSWORD_LENGTH, `Use at least ${MIN_PASSWORD_LENGTH} characters.`),
});

export const magicLinkSchema = z.object({ email });

export const companySchema = z.object({
  companyName: z.string().trim().min(2, "Enter your company's name.").max(120),
  fullName: z.string().trim().max(120).default(""),
});

export const ROLES = ["admin", "engineer", "viewer"] as const;

export const inviteSchema = z.object({
  email,
  role: z.enum(ROLES, { error: "Choose a role." }).default("engineer"),
});

export const joinSchema = z.object({
  token: z.uuid("This invitation link is not valid."),
  fullName: z.string().trim().max(120).default(""),
});

/** What a form action returns to the page: an error to fix, or a message to read. */
export type FormState = {
  error?: string;
  message?: string;
  /** The email as typed, so the form can refill it (React resets forms after an action). */
  email?: string;
  /** A link to show the user, e.g. a new invitation to copy and share. */
  link?: string;
};

/** Parses FormData with a schema; returns the data or the first error message. */
export function parseForm<T extends z.ZodType>(
  schema: T,
  formData: FormData,
): { ok: true; data: z.infer<T> } | { ok: false; error: string } {
  const result = schema.safeParse(Object.fromEntries(formData));
  if (result.success) return { ok: true, data: result.data };
  return { ok: false, error: result.error.issues[0]?.message ?? "Check the form and try again." };
}
