# Spudlog

The daily drilling report, without the Excel workbook.

## Links

- Live demo, no sign-up: [spudlog.williamsab.dev/demo](https://spudlog.williamsab.dev/demo)
- The app: [spudlog.williamsab.dev](https://spudlog.williamsab.dev)

## Screenshots

The demo well's dashboard: depth, days behind plan, projected finish, NPT and planned vs actual depth.

![Well dashboard with depth, days behind plan, projected finish, NPT and the planned vs actual depth chart](docs/screenshots/dashboard.png)

A daily drilling report, laid out for printing.

![Printable daily drilling report with depth, footage, ROP, NPT and the day's activity lines](docs/screenshots/daily-report.png)

Costs against the AFE, with flags for what needs attention.

![Cost dashboard with spend against the AFE, warnings and spend by bucket](docs/screenshots/costs.png)

A running tally for the intermediate casing, with each joint's depth.

![Running tally with target shoe, float collar, left to run and the depth of every joint](docs/screenshots/tubulars.png)

## The problem

Drilling teams track the daily drilling report (DDR), lost time (NPT), costs and casing pipe in Excel workbooks. One person usually keeps them up to date and builds the charts by hand. The office often waits a day for numbers, and every copy of the workbook is a little different.

## What it does

**Drilling**

- Daily drilling report entered on a phone, with no signal if need be. It syncs when there is signal.
- Planned vs actual depth, from the reports.
- NPT by vendor and by cause.
- ROP by hole section.
- Projected finish date from progress so far.
- Report history, a printable DDR (save it as a PDF from the browser) and an Excel export.
- Import earlier reports from CSV.

**Costs**

- AFE by bucket and hole section, in naira or dollars. Paste it from Excel.
- Vendors, contracts and rates. Costs filled from the DDRs at day rate or standby.
- Spend against the AFE, with flags when a bucket passes the warning level or goes over.
- Ticket check: vendor statements checked against the contract and the DDR.
- Cash plan by month and an estimated final cost.
- Excel export and a printable cost report.

**Pipe**

- Item catalogue for casing, tubing and accessories.
- Stock by location, worked out from receipts, transfers, returns, rejected joints and joints run. Import the yard's stock sheet.
- Each well's needs, with a shortage list of what to send and what to order.
- Running tally on a phone, offline too, with each joint's depth, the float collar and what is left to run.
- Space-out options to land the string at the hanger.
- Excel export of stock and of each tally, and a printable tally sheet.

**Team**

- Invite colleagues by link. Roles for admins, engineers, cost controllers, materials staff and viewers.

## Fallbacks

- No signal at the wellsite: reports and tallies are saved on the phone and sent later.
- Sync sent twice: it is harmless, and an older edit never overwrites a newer one.
- Reports kept outside Spudlog: import them from CSV.
- AFE, stock sheet or vendor statement in Excel: paste or import it, checked row by row before saving.
- A chart that is hard to read: every chart has a table of the same numbers.
- Too little data for a forecast: the plan's finish date is shown, and labelled as such.
- A cost missing from the DDRs: enter the line by hand.
- Anything you need outside the app: export to Excel, or print the page.

## Stack

- Next.js 16.5 (App Router), React 19.3 and TypeScript 5
- Tailwind CSS 4.3
- Supabase: Postgres, Auth and Row Level Security (supabase-js 2.120)
- Recharts 3.11 for charts
- SheetJS 0.20 for Excel import and export
- Zod 4 for input checks
- IndexedDB and a service worker for offline use
- Vitest 5 and PGlite 0.6 for unit and database tests, Playwright 1.66 for browser tests
- Hosted on Vercel. It runs on free tiers.

## Run it locally

You need Node 22 or later and pnpm.

1. Install:

   ```bash
   pnpm install
   ```

2. Start the app. The demo pages work with no setup:

   ```bash
   pnpm dev
   ```

   Open http://localhost:3000/demo.

3. For sign-in and real wells, create a free Supabase project. Follow [docs/SETUP.md](docs/SETUP.md), which takes about 10 minutes. It covers running the migrations in `supabase/migrations/`.
4. Copy `.env.example` to `.env.local` and fill in the values from your Supabase project.
5. Load the demo company and make your account its admin:

   ```bash
   pnpm db:seed you@example.com
   ```

6. Run the checks:

   ```bash
   pnpm test     # unit tests and the schema in an in-process Postgres
   pnpm check    # typecheck, lint, tests and build
   pnpm build && pnpm e2e    # browser tests on a desktop and a phone
   ```

## Status

An early version, built by Williams Balogun. Feedback from drilling and well engineers is welcome. Get in touch through [williamsab.dev](https://williamsab.dev). Design notes, decisions and the roadmap are in [docs/](docs/).

## License

All rights reserved. See [LICENSE](LICENSE).
