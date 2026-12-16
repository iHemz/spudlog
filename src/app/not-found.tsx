import type { Metadata } from "next";
import Link from "next/link";
import { LogoMark } from "@/components/app/Icons";

export const metadata: Metadata = { title: "Page not found" };

/** Any address with no page, and any well or report this member can't see. */
export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-slate-50 px-4 text-slate-900">
      <div className="w-full max-w-sm">
        <Link href="/" className="inline-flex items-center gap-2.5 font-semibold">
          <LogoMark className="size-8" />
          Spudlog
        </Link>
        <p className="mt-8 font-mono text-sm font-semibold text-orange-700">404</p>
        <h1 className="mt-1 text-2xl font-semibold">That page isn&apos;t here</h1>
        <p className="mt-3 text-sm text-slate-600">
          The link may be old, or the well belongs to a company you&apos;re not a member of.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            href="/wells"
            className="inline-flex min-h-11 items-center rounded-lg bg-orange-600 px-4 text-sm font-semibold text-white hover:bg-orange-700"
          >
            Go to your wells
          </Link>
          <Link
            href="/"
            className="inline-flex min-h-11 items-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium hover:bg-slate-50"
          >
            Home
          </Link>
        </div>
      </div>
    </main>
  );
}
