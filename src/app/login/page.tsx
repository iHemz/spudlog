import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { LoginForm } from "@/components/auth/LoginForm";
import { isSupabaseConfigured } from "@/lib/env";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center px-4 py-12">
      <Link href="/" className="mb-8 text-sm font-semibold uppercase tracking-widest text-orange-600">
        Spudlog
      </Link>
      {isSupabaseConfigured() ? (
        <Suspense fallback={<div className="h-72 w-full max-w-sm" />}>
          <LoginForm />
        </Suspense>
      ) : (
        <p className="max-w-sm rounded-md bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Sign-in isn&apos;t set up on this copy yet: add the Supabase keys to{" "}
          <code>.env.local</code> (see <code>.env.example</code>). The{" "}
          <Link href="/demo" className="underline">demo well</Link> works without them.
        </p>
      )}
    </main>
  );
}
