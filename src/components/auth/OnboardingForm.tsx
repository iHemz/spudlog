"use client";

import { useActionState } from "react";
import { createCompany } from "@/app/onboarding/actions";
import { Alert } from "./LoginForm";

export function OnboardingForm() {
  const [state, action, pending] = useActionState(createCompany, {});
  return (
    <form action={action} className="space-y-4">
      <label className="block text-sm">
        <span className="font-medium text-slate-700">Company name</span>
        <input
          name="companyName"
          required
          minLength={2}
          maxLength={120}
          autoComplete="organization"
          className="mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-base focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-200"
        />
      </label>
      <label className="block text-sm">
        <span className="font-medium text-slate-700">Your name</span>
        <input
          name="fullName"
          maxLength={120}
          autoComplete="name"
          className="mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-base focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-200"
        />
      </label>
      {state.error && <Alert kind="error">{state.error}</Alert>}
      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-md bg-orange-600 px-4 py-2.5 font-medium text-white hover:bg-orange-700 disabled:opacity-60"
      >
        {pending ? "Creating…" : "Create company"}
      </button>
    </form>
  );
}
