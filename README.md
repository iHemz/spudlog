# Spudlog

**The daily drilling report, without the Excel workbook.**

Spudlog replaces the workbooks a well engineering team uses to track a well day by day. The
wellsite engineer files the daily drilling report (DDR) on a phone in under ten minutes, even
offline. The office sees planned vs actual depth, NPT by vendor and category, ROP by section and
a projected finish date, all computed from those reports with no manual charting. The cost
controller tracks spend against the AFE: costs filled from the same reports, vendor statements
checked against contracts and the DDR, and an estimated final cost.

**Live demo:** [spudlog.williamsab.dev/demo](https://spudlog.williamsab.dev/demo) shows a
fictional 9,500 ft land well, 14 days in, 1.6 days behind plan, and
[its costs](https://spudlog.williamsab.dev/demo/costs) against a ₦2.76 bn AFE. No login needed.

> Status: v1 in pilot, with the AFE cost tracker (the first v2 module) ready to try. Wells and
> plans, the DDR form (offline included), the dashboard, history, printable DDRs, Excel export,
> CSV import, team invites and costs are done. See [docs/ROADMAP.md](docs/ROADMAP.md).

![Well dashboard: depth, days behind plan, projected finish, NPT, and the planned vs actual depth curve](docs/screenshots/dashboard.png)

| The DDR on a phone, NPT logged inline | The printed DDR |
| --- | --- |
| ![Daily report form on a phone, with an NPT line and its cause and vendor](docs/screenshots/report-form-phone.png) | ![Printable A4 daily drilling report](docs/screenshots/daily-report.png) |

## How the wellsite works offline

The report is written to the phone (IndexedDB) before anything is sent, then synced to
`POST /api/v1/sync/reports` when there is signal; a replay is harmless and an older edit never
overwrites a newer one. A service worker keeps the app and each well's report form on the
phone, so it opens with no signal at all. Details: [ADR-005](docs/DECISIONS.md).

## What it does (v1)

| Feature | Fallback when something fails |
| --- | --- |
| Wells, hole sections and the planned days-vs-depth curve | Paste the plan from Excel |
| Daily drilling report with activity lines and a 24-hour check | Saved on the device, synced later; CSV import |
| NPT log by category and vendor | NPT as a DDR line, reclassified later |
| Planned vs actual chart | The same numbers as a table; Excel export |
| NPT and ROP views | Sortable tables |
| Lookahead finish date | The plan's date, labelled, when data is thin |
| Excel export and printable DDR | CSV; print the page |
| AFE by bucket and hole section, naira or dollars | Paste it from Excel |
| Contracts and cost lines; vendor statements | CSV import, checked row by row |
| Costs filled from the DDRs (day rate, standby, zero rate) | Enter the line by hand |
| Spend vs AFE with overrun flags; ticket check | Excel export; printable cost report |
| Cash plan and estimated final cost | The same numbers as a table |

## Stack

Next.js 16 (App Router) · TypeScript · Tailwind · Supabase (Postgres, Auth, Row Level
Security) · Recharts · SheetJS · IndexedDB + a service worker · Vitest · Playwright · Vercel.
Runs entirely on free tiers.

Why these, and why REST rather than GraphQL, gRPC or tRPC: [docs/DECISIONS.md](docs/DECISIONS.md).

## Run it

Needs Node 22+ and pnpm.

```bash
pnpm install
pnpm dev            # http://localhost:3000, the demo works with no setup
pnpm test           # calculations, parsers, and the schema in an in-process Postgres
pnpm check          # typecheck, lint, test, build
pnpm e2e            # browser tests on desktop and phone (after pnpm build)
```

Sign-in and real wells need a free Supabase project: follow [docs/SETUP.md](docs/SETUP.md)
(about 10 minutes). Then `pnpm db:seed you@example.com` loads the demo well and its costs into it.

## Layout

```
src/lib/drilling/      Domain: types, calculations, DDR checks, imports, demo well (pure TS, tested)
src/lib/costs/         Costs: AFE, contracts, fill from DDRs, ticket check, cash plan (pure TS, tested)
src/lib/tubulars/      Tubulars: pipe catalogue and data checks; stock and tallies to come (pure TS, tested)
src/lib/offline/       Device outbox and sync
src/components/        React components by feature
src/app/               Routes: pages, /demo, /api/v1, /dev (test playground, off in production)
e2e/                   Playwright tests
public/sw.js           Service worker
supabase/migrations/   Schema, Row Level Security, RPCs
scripts/               Seed script
docs/                  Analysis, architecture, decisions, roadmap
```

## Docs

- [Systems analysis](docs/ANALYSIS.md): problem, stakeholders, requirements, feasibility, gaps in the scope
- [Architecture](docs/ARCHITECTURE.md): containers, data model, algorithms, offline sync, cost, security, scaling
- [Decisions](docs/DECISIONS.md): the ADRs
- [Roadmap](docs/ROADMAP.md): plan to v1 and beyond
- [Setup](docs/SETUP.md): creating the Supabase project and email sending
- [Pilot guide](docs/PILOT.md): for a team trying Spudlog on a real well
- [Comparison](docs/COMPARISON.md): v1 against OpenWells and similar suites, and what it means for v2

The README screenshots are regenerated with `scripts/screenshots.mts`.
