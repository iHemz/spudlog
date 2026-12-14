import Link from "next/link";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center gap-6 px-6 py-16">
      <p className="text-sm font-semibold uppercase tracking-widest text-orange-600">Spudlog</p>
      <h1 className="text-4xl font-semibold leading-tight">
        The daily drilling report, without the Excel workbook.
      </h1>
      <p className="text-lg text-slate-600">
        Wellsite engineers enter the DDR in under ten minutes, on a phone, even offline. The office
        sees planned vs actual depth, NPT by vendor, ROP by section and a projected finish date,
        updated from those reports with no manual charting.
      </p>
      <div className="flex flex-wrap gap-3">
        <Link
          href="/demo"
          className="rounded-md bg-orange-600 px-4 py-2 font-medium text-white hover:bg-orange-700"
        >
          See the demo well
        </Link>
        <Link
          href="/login"
          className="rounded-md border border-slate-300 bg-white px-4 py-2 font-medium hover:bg-slate-50"
        >
          Sign in
        </Link>
      </div>
    </main>
  );
}
