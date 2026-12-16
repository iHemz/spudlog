# Roadmap

The scope planned v1 for Thursday 3 December 2026. That date has passed, so this is the
re-plan from Monday 14 December 2026, in working days. Each day ends with something that runs.

## Done (14 Dec)

- Repo, Next.js 16 + TypeScript + Tailwind, Vitest, CI workflow
- Domain module `src/lib/drilling`: types, ROP, NPT summary (with the unclassified-line rule),
  plan interpolation, plan-scaled lookahead, 24-hour check, Excel/CSV plan parser (23 tests)
- Postgres schema: 8 tables, RLS, composite tenant keys, `bootstrap_company`,
  idempotent `upsert_daily_report`; 6 tests run it in an in-process Postgres (PGlite) and
  check tenancy, roles and sync, with no Docker
- Demo well (9,500 ft, 4 sections, 25 planned days, 14 reports, NPT) and public `/demo` dashboard
- `GET /api/v1/demo/well`; seed script for the database
- Analysis, architecture and decisions docs

Deployed early: https://spudlog.williamsab.dev (also spudlog.vercel.app), on Vercel's free plan.

## v1 (target: Tuesday 22 December 2026)

| Day | Deliverable |
| --- | --- |
| 1 · Tue 15 Dec | ✅ Login (password, sign-up, email link), company onboarding (`bootstrap_company`), proxy session refresh and route guard, signed-in wells shell. Supabase project: follow docs/SETUP.md |
| 2 · Wed 16 Dec | ✅ Wells list with depth, day and behind/ahead; new-well form (sections, plan pasted from Excel with live preview), saved in one transaction by `create_well`; well page on the dashboard components. Apply migration `20261216000000_create_well.sql` |
| 3 · Thu 17 Dec | ✅ DDR form (new and edit): header, chained activity lines, live 24-hour check, NPT cause and vendor inline, prefill from the previous report; `save_daily_report` stores report, lines and NPT in one transaction. Apply migration `20261217000000_save_daily_report.sql` |
| 4 · Fri 18 Dec | ✅ Offline outbox (IndexedDB) + `POST /api/v1/sync/reports`; header badge (waiting / needs attention / offline) with retry; conflict and refusal flags; report checks run on the device. No migration. Service worker: the app and every well's report form open with no signal, once the wells list has been opened with signal; installable to the home screen |
| 5 · Mon 21 Dec | ✅ Reports history (day, footage, ROP, NPT, hours check); printable A4 DDR, also public for the demo well; Excel export `GET /api/v1/wells/{id}/export` (6 sheets); footage derived from depths on read, so correcting an old depth fixes the next day. No migration |
| 6 · Tue 22 Dec | ✅ CSV import of earlier reports with preview; Playwright tests (report form, offline outbox, import, public pages, phone layout) in CI; README screenshots; pilot guide for Victor |

## v1.1 (after Victor's feedback)

- Activity codes and NPT categories per company (answers to the open questions)
- Metres / midnight display settings
- Audit log of edits (triggers), needed once contractors dispute NPT
- ✅ Team invites by shareable link (email-bound, single-use, 14 days); Team page to change roles or remove members. Migration `20261218000000_invitations.sql`
- ✅ Keep-alive for the free database: `GET /api/v1/health` called every 3 days by `.github/workflows/keep-alive.yml`
- GitHub Actions: nightly `pg_dump` backup of the database
- OpenAPI document for `/api/v1`

## v2

Shaped by [docs/COMPARISON.md](COMPARISON.md): cost and AFE tracking first, then client and
regulator DDR formats and office approval of the day's report.

## Later products (out of scope for v1)

OCTG inventory and tallies; directional surveys; live rig data (WITSML).

## Open questions for Victor

- Which activity codes and NPT categories does his team actually use?
- Is depth reported at 06:00 or midnight, in feet or metres?
- What must a DDR export look like for the client or regulator?
- Can he share a blank or anonymised DDR and NPT sheet to model the import on?
- Would he test v1 on a real well's numbers, with names removed?
- What does his team use today for DDRs and NPT: Excel, OpenWells, DrillOps (IDS), WellView, something else? That decides whether Spudlog replaces it or sits beside it.

## AFE cost tracker (v2, first module)

Scope: the "AFE Cost Tracker: Scope" doc. Decisions: ADR-009.

| Day | Work |
| --- | --- |
| 1 · Wed 16 Dec | ✅ Cost tables and RLS, Cost role, AFE setup with paste from Excel. Migration `20261219000000_cost_tracker.sql` |
| 2 · Thu 17 Dec | ✅ Vendors and contracts, cost lines with filters and status, vendor statement import checked against the contract |
| 3 · Fri 18 Dec | ✅ "Fill from DDRs": operating time at the day rate, NPT at standby, the vendor's own NPT at zero; safe to re-run. Migration `20261220000000_cost_quantity_precision.sql` |
| 4 · Sat 19 Dec | ✅ Cost dashboard (spend vs AFE by bucket and section, flags, spend to date), ticket check against contracts and DDRs |
| 5 · Mon 21 Dec | ✅ Cash plan and estimated final cost, Excel export, printable cost report, demo costs (`/demo/costs`, `pnpm db:seed`) |
| 6 · Tue 22 Dec | ✅ Phone check of every cost screen (and fixes), pilot guide, deploy; note to Victor drafted |

Questions for Victor on costs: which buckets his AFE uses and whether they split by section;
NGN, USD or both and how the rate is set; how standby and NPT days are charged, and whether a vendor's own breakdown is zero rate (and after how many hours); when a cost
counts as committed; payment terms (30 days assumed) and whether a payment date should be recorded; a blank or anonymised AFE and cost tracker to model imports on.

## OCTG and tally manager (v2, second module)

Scope: the "OCTG and Tally Manager: Scope" doc. Decisions: ADR-010. Live with demo data by
Wednesday 6 January 2027.

| Day | Work |
| --- | --- |
| 1 · Wed 23 Dec | ✅ Six tables and RLS, Materials role, item catalogue with standard names, data checks and the cleanup list. Migration `20261221000000_tubulars.sql` |
| 2 · Thu 24 Dec | ✅ Stock view with low and below-zero flags, movements (receipt, transfer, return, reject, correction) checked as typed, yards and vendors, stock sheet import with preview. No migration |
| 3 · Mon 28 Dec | ✅ Tally builder: add, reorder and measure joints, depth of each line from the shoe, float collar depth, left to run; shoe, collar, length and stock checks; kept on the device and synced through the outbox; mark as run (off the well's stock) and reopen. Apply migration `20261222000000_save_tally.sql` |
| 4 · Tue 29 Dec | ✅ Space-out in the tally builder: up to three ways to land the string at the hanger with the shoe within a tolerance above target (2 ft by default), using the well's matching pups first, then standard API pup lengths to order, and leaving joints on the rack when it is too long; Apply puts the pups below the top joint. No migration |
| 5 · Mon 4 Jan | ✅ Needs by well and section (with a suggestion from the section depth), covered by what is at the well and what has been run; shortages to order and what to send from the yards; Excel workbooks for stock (stock, shortages, needs, movements) and for each tally; printable tally sheet; demo pipe data in `pnpm db:seed` and on the public `/demo/tubulars`. No migration |
| 6 · Wed 6 Jan | ✅ Browser tests of the tally builder (server refusal and conflict, blocking errors, run blockers, missing tally); phone pass (16 px inputs so iOS doesn't zoom, 40 px line buttons); `/tubulars` now behind sign-in in the proxy; live check of days 1–5; note to Victor drafted |

Questions for Victor on tubulars: how his team names OCTG items today and what made the old
tracker messy; whether the tally is in feet, with or without thread loss, and who measures it;
which accessories go in a typical string; which space-out targets matter (shoe, hanger or both);
a blank or anonymised tally sheet and stock sheet to model the import on.
