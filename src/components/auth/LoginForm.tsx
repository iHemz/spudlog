"use client";

import { useActionState, useState } from "react";
import { useSearchParams } from "next/navigation";
import { sendMagicLink, signIn, signUp } from "@/app/login/actions";
import type { FormState } from "@/lib/auth/forms";
import { MIN_PASSWORD_LENGTH } from "@/lib/auth/forms";

type Mode = "signin" | "signup" | "link";

const MODES: { id: Mode; label: string }[] = [
  { id: "signin", label: "Sign in" },
  { id: "signup", label: "Create account" },
  { id: "link", label: "Email me a link" },
];

const LINK_ERROR = "That sign-in link has expired or was already used. Request a new one.";

/** Sign in with a password, create an account, or get a one-time email link. */
export function LoginForm() {
  const params = useSearchParams();
  const next = params.get("next") ?? "";
  const [mode, setMode] = useState<Mode>("signin");

  return (
    <div className="w-full max-w-sm">
      <div role="tablist" aria-label="How to sign in" className="mb-6 flex rounded-lg bg-slate-100 p-1 text-sm">
        {MODES.map((m) => (
          <button
            key={m.id}
            type="button"
            role="tab"
            aria-selected={mode === m.id}
            onClick={() => setMode(m.id)}
            className={`flex-1 rounded-md px-2 py-1.5 font-medium ${
              mode === m.id ? "bg-white shadow-sm" : "text-slate-500 hover:text-slate-800"
            }`}
          >
            {m.label}
          </button>
        ))}
      </div>

      {params.get("error") === "link" && <Alert kind="error">{LINK_ERROR}</Alert>}

      {/* key resets each form's state when switching tabs */}
      {mode === "signin" && <AuthForm key="signin" action={signIn} next={next} submit="Sign in" withPassword />}
      {mode === "signup" && (
        <AuthForm key="signup" action={signUp} next={next} submit="Create account" withPassword newPassword />
      )}
      {mode === "link" && (
        <AuthForm key="link" action={sendMagicLink} next={next} submit="Send sign-in link">
          <p className="text-sm text-slate-500">
            For when you can&apos;t remember your password. We&apos;ll email a link that signs you in once.
          </p>
        </AuthForm>
      )}
    </div>
  );
}

function AuthForm({
  action,
  next,
  submit,
  withPassword,
  newPassword,
  children,
}: {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  next: string;
  submit: string;
  withPassword?: boolean;
  newPassword?: boolean;
  children?: React.ReactNode;
}) {
  // Remember the email typed, so a failed attempt doesn't make the user retype it.
  const [state, formAction, pending] = useActionState<FormState, FormData>(
    async (prev: FormState, formData: FormData) => ({
      ...(await action(prev, formData)),
      email: formData.get("email")?.toString() ?? "",
    }),
    {},
  );

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="next" value={next} />
      {children}
      <Field
        label="Work email"
        name="email"
        type="email"
        autoComplete="email"
        inputMode="email"
        defaultValue={state.email}
        key={state.email}
      />
      {withPassword && (
        <Field
          label="Password"
          name="password"
          type="password"
          autoComplete={newPassword ? "new-password" : "current-password"}
          minLength={newPassword ? MIN_PASSWORD_LENGTH : undefined}
          hint={newPassword ? `At least ${MIN_PASSWORD_LENGTH} characters.` : undefined}
        />
      )}
      {state.error && <Alert kind="error">{state.error}</Alert>}
      {state.message && <Alert kind="info">{state.message}</Alert>}
      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-md bg-orange-600 px-4 py-2.5 font-medium text-white hover:bg-orange-700 disabled:opacity-60"
      >
        {pending ? "Please wait…" : submit}
      </button>
    </form>
  );
}

function Field({
  label,
  hint,
  ...input
}: { label: string; hint?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="block text-sm">
      <span className="font-medium text-slate-700">{label}</span>
      <input
        required
        className="mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-base focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-200"
        {...input}
      />
      {hint && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}
    </label>
  );
}

export function Alert({ kind, children }: { kind: "error" | "info"; children: React.ReactNode }) {
  return (
    <div
      role={kind === "error" ? "alert" : "status"}
      className={`rounded-md px-3 py-2 text-sm ${
        kind === "error" ? "bg-red-50 text-red-800" : "bg-emerald-50 text-emerald-800"
      }`}
    >
      {children}
    </div>
  );
}
