"use client";

import "./globals.css";

/**
 * Last resort when the app itself fails, which on a rig is nearly always a
 * dropped connection mid-click. A full page load lets the service worker
 * serve the copy saved on the phone, so that is what "Try again" does.
 */
export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  const offline = typeof navigator !== "undefined" && !navigator.onLine;
  return (
    <html lang="en" className="h-full antialiased">
      <body className="flex min-h-full flex-col items-center justify-center bg-slate-50 px-4 text-slate-900">
        <div className="w-full max-w-sm">
          <p className="text-sm font-semibold uppercase tracking-widest text-orange-600">Spudlog</p>
          <h1 className="mt-2 text-2xl font-semibold">{offline ? "No connection" : "Something went wrong"}</h1>
          <p className="mt-3 text-sm text-slate-600">
            {offline
              ? "That page needs a signal or a copy saved on this phone. Reports you saved are safe on the device and will be sent when you're back online."
              : "The page didn't load. Reports you saved are safe on the device."}
          </p>
          <div className="mt-6 flex gap-3">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="rounded-md bg-orange-600 px-4 py-2.5 font-medium text-white hover:bg-orange-700"
            >
              Try again
            </button>
            {/* A full load on purpose, so the service worker can answer it. */}
            <button
              type="button"
              // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- a full load, so the service worker can answer offline
              onClick={() => window.location.assign("/wells")}
              className="rounded-md border border-slate-300 bg-white px-4 py-2.5 font-medium hover:bg-slate-50"
            >
              Your wells
            </button>
          </div>
          {error.digest && <p className="mt-6 text-xs text-slate-400">Error {error.digest}</p>}
        </div>
      </body>
    </html>
  );
}
