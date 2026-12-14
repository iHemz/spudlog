# Spudlog

**The daily drilling report, without the Excel workbook.**

Spudlog replaces the workbooks a well engineering team uses to track a well day by day. The
wellsite engineer files the daily drilling report (DDR) on a phone in under ten minutes, even
offline. The office sees planned vs actual depth, NPT by vendor and category, ROP by section and
a projected finish date, all computed from those reports with no manual charting.

**Live demo:** [spudlog.williamsab.dev/demo](https://spudlog.williamsab.dev/demo) shows a
fictional 9,500 ft land well, 14 days in, 1.6 days behind plan. No login needed.

> Status: early build. The demo dashboard, drilling calculations, database schema and sign-in
> are done; well setup, the DDR form and offline sync are next. See [docs/ROADMAP.md](docs/ROADMAP.md).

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

## Stack

Next.js 16 (App Router) · TypeScript · Tailwind · Supabase (Postgres, Auth, Row Level
Security) · Recharts · SheetJS · IndexedDB · Vitest · Vercel. Runs entirely on free tiers.

Why these, and why REST rather than GraphQL, gRPC or tRPC: [docs/DECISIONS.md](docs/DECISIONS.md).

## Run it

Needs Node 22+ and pnpm.

```bash
pnpm install
pnpm dev            # http://localhost:3000, the demo works with no setup
pnpm test           # the drilling calculations
pnpm check          # typecheck, lint, test, build: what CI runs
```

Sign-in and real wells need a free Supabase project: follow [docs/SETUP.md](docs/SETUP.md)
(about 10 minutes). Then `pnpm db:seed you@example.com` loads the demo well into it.

## Layout

```
src/lib/drilling/      Domain: types, calculations, plan import, demo well (pure TS, tested)
src/components/        React components by feature
src/app/               Routes: pages, /demo, /api/v1
supabase/migrations/   Schema, Row Level Security, RPCs
scripts/               Seed script
docs/                  Analysis, architecture, decisions, roadmap
```

## Docs

- [Systems analysis](docs/ANALYSIS.md): problem, stakeholders, requirements, feasibility, gaps in the scope
- [Architecture](docs/ARCHITECTURE.md): containers, data model, algorithms, offline sync, cost, security, scaling
- [Decisions](docs/DECISIONS.md): the ADRs
- [Roadmap](docs/ROADMAP.md): plan to v1 and beyond
- [Setup](docs/SETUP.md): creating the Supabase project
