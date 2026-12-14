import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Offline" };

/** Shown by the service worker for a page this device hasn't saved yet. */
export default function OfflinePage() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-12">
      <p className="text-sm font-semibold uppercase tracking-widest text-orange-600">Spudlog</p>
      <h1 className="mt-2 text-2xl font-semibold">No connection</h1>
      <p className="mt-3 text-slate-600">
        This page hasn&apos;t been saved on this device yet. Pages you&apos;ve opened with signal,
        and every well&apos;s report form once you&apos;ve opened the wells list, work offline.
      </p>
      <p className="mt-3 text-slate-600">
        Reports you save offline are kept on this device and sent when the connection returns.
      </p>
      <Link href="/wells" className="mt-6 self-start rounded-md bg-orange-600 px-4 py-2 font-medium text-white hover:bg-orange-700">
        Go to wells
      </Link>
    </main>
  );
}
