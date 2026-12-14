import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";

/**
 * Pages for end-to-end tests: real components over the demo well, with no
 * login or database. They exist only when SPUDLOG_PLAYGROUND=1 at runtime
 * (the e2e server), so the live site answers 404.
 */
export function Playground({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-6">
      <Suspense fallback={null}>
        <Gate>
          <p className="mb-4 rounded-md bg-slate-200 px-3 py-2 text-sm">Test playground: {title}</p>
          {children}
        </Gate>
      </Suspense>
    </main>
  );
}

async function Gate({ children }: { children: ReactNode }) {
  await connection(); // read the flag per request, not at build time
  if (process.env.SPUDLOG_PLAYGROUND !== "1") notFound();
  return children;
}

export const PLAYGROUND_USER = "00000000-0000-4000-8000-00000000e2e0";
