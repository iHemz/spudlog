# Architecture

Design goals, in order: the wellsite engineer can always save a report; the numbers are
always right; it costs nothing until a client pays; one developer can run it.

## 1. Context

```mermaid
flowchart LR
  E[Wellsite engineer<br/>phone or laptop, poor link] -->|DDR, NPT| S((Spudlog))
  O[Office engineer / asset manager] -->|reads, exports| S
  A[Company admin] -->|users, wells, plans| S
  S -->|Excel, printable DDR| O
  X[Existing Excel workbooks] -->|CSV / paste import| S
```

## 2. Containers

```mermaid
flowchart TB
  subgraph Device[Browser on the rig or in the office]
    UI[Next.js pages<br/>React]
    Q[(IndexedDB<br/>offline queue)]
    UI <--> Q
  end
  subgraph Vercel[Vercel, free tier]
    RSC[Server Components<br/>read + compute dashboard]
    API[REST /api/v1<br/>sync, exports, integrations]
  end
  subgraph Supabase[Supabase, free tier]
    AUTH[Auth<br/>email+password, magic link]
    PG[(Postgres<br/>RLS per company)]
  end
  UI --> RSC
  Q -->|replay when online| API
  RSC --> PG
  API --> PG
  UI --> AUTH
```

**One deployable.** The Next.js app is both the UI and the API. No separate backend service,
no message queue, no cache: the data per well is small (≤ 100 reports, ≤ 2,000 activity lines),
so Postgres plus in-process computation is fast enough for years. Each extra service would
add a free-tier limit to watch and a thing to break.

## 3. Code layers

```
src/
  app/                 Routes only: pages, layouts, route handlers. Thin.
    api/v1/            Versioned REST endpoints (JSON)
    demo/              Public demo, static, no database
  components/          React components, grouped by feature (dashboard/, report/, wells/)
  lib/
    drilling/          The domain: types, calculations, plan import, demo well.
                       Pure TypeScript, no React, no database: fully unit-tested.
    supabase/          Database clients (browser, server). The only code that knows Supabase.
    format.ts          Display formatting
supabase/migrations/   SQL schema, RLS policies and RPCs, in order
scripts/               Developer scripts (seed)
```

The rule that keeps it maintainable: **`lib/drilling` depends on nothing.** Pages fetch rows,
hand them to `lib/drilling`, and render the result. That module is where the engineering
knowledge lives, it is what the tests cover, and it can move to a mobile app or a worker
unchanged.

## 4. Data model

```mermaid
erDiagram
  companies ||--o{ profiles : employs
  companies ||--o{ wells : owns
  wells ||--o{ hole_sections : "planned in"
  wells ||--o{ plan_points : "planned as"
  wells ||--o{ daily_reports : "reported by"
  hole_sections |o--o{ daily_reports : "drilled in"
  daily_reports ||--|{ report_activities : "made of"
  wells ||--o{ npt_events : "lost time"
  daily_reports |o--o{ npt_events : "recorded on"
```

- Every table carries `company_id`. Children reference parents by `(id, company_id)`, so the
  database itself refuses a report pointing at another company's well, even if app code is wrong.
- `daily_reports.id` is generated on the device (UUID). `unique (well_id, report_date)`.
- Derived numbers (ROP, cumulative days, NPT totals, lookahead) are **computed, not stored**,
  so they can never disagree with the reports. The cost is a few milliseconds per page.

## 5. Key algorithms (src/lib/drilling/calc.ts)

| Number | Definition |
| --- | --- |
| Day | Days since spud; the report dated the day after spud is day 1 |
| ROP | Footage ÷ hours coded `drilling`, per day and per section |
| NPT total | Sum of NPT events, plus NPT activity lines no event covers ("unclassified") |
| NPT rate | NPT hours ÷ (reports × 24 h) |
| Days behind plan | Day now − the earliest day the plan reached today's depth |
| Lookahead | Days so far + remaining planned days × (actual days ÷ planned days to reach today's depth). Scaling the plan keeps its flat time for casing, cementing and logging; extrapolating ft/day would not. With fewer than 3 reports, the plan's own finish date, labelled as such. |

## 6. Offline sync

```mermaid
sequenceDiagram
  participant F as DDR form
  participant Q as IndexedDB queue
  participant A as POST /api/v1/sync/reports
  participant DB as Postgres (upsert_daily_report)
  F->>Q: save {id: device UUID, client_updated_at, report, lines}
  F-->>F: show "Saved offline"
  loop when online (on load, on 'online' event, every 60 s)
    Q->>A: replay oldest item
    A->>DB: upsert in one transaction (RLS applies)
    DB-->>A: created | updated | stale
    A-->>Q: 200 → remove item; 409 date clash → keep, flag conflict
  end
  Q-->>F: show "Synced"
```

Why it is safe: the id is fixed on the device, so replaying is idempotent; the RPC writes the
report and its lines in one transaction, so a half-synced report cannot exist; an older edit
never overwrites a newer one (`client_updated_at`). One report has one author in practice, so
last-writer-wins is enough. No CRDTs, no sync service.

## 7. Cost: free tiers and their limits

| Part | Service and plan | Limit that matters | Mitigation |
| --- | --- | --- | --- |
| App + API | Vercel Hobby, $0 | **Non-commercial use only**; 100 GB bandwidth | Fine for the demo and an unpaid pilot. First paying client → Vercel Pro ($20/mo) or Cloudflare Workers free tier (commercial use allowed) via OpenNext |
| Database + Auth | Supabase Free, $0 | 500 MB DB; pauses after 7 days idle; no automatic backups | 500 MB ≈ thousands of well-years of DDRs. A GitHub Action calls `/api/v1/health` every 3 days to keep it active; a nightly `pg_dump` to a private artifact is planned. The demo page needs no DB, so the pitch link never breaks |
| Auth email | Resend free tier as Supabase SMTP | 3,000 emails/month, 100/day, one domain | Plenty for a pilot; the next tier is paid (docs/SETUP.md) |
| CI | GitHub Actions, $0 | 2,000 min/mo on private repos (unlimited on public) | Public repo for the portfolio; CI run is ~2 min |
| Excel | SheetJS CE (Apache-2.0), installed from the SheetJS CDN | npm's `xlsx` is stale; the CDN build is current | Pinned tarball URL in package.json |
| Charts | Recharts (MIT) | — | Every chart also renders as a table |
| Page views | Vercel Web Analytics on Hobby | Monthly event allowance; custom events are a paid feature | Page views only; whether DDRs are filed comes from the database (`pnpm db:stats`) |
| PDF | Browser print of a print-styled page | — | No server PDF renderer to host |

**Total: $0/month.** First paying client: about $45/month (Vercel Pro + Supabase Pro), which
also buys daily backups, the thing an operator will ask about first.

## 8. Security

- Auth by Supabase (bcrypt passwords, JWT sessions in HTTP-only cookies via `@supabase/ssr`).
- Authorization in the database: RLS on every table, policies built on `current_company_id()`
  and `can_write()`. A bug in a page cannot leak another firm's data.
- The service-role key is used only by the local seed script, never by the deployed app.
- RPCs that change data run as the caller (`security invoker`) so RLS still applies; the two
  helper lookups are `security definer` with an empty `search_path`.
- Exports go through the server with the user's session, so they obey RLS too.

## 9. How it scales

The load is tiny: a rig files one DDR a day; a firm with 20 active wells writes ~20 reports a
day and reads a few hundred dashboards. Postgres on the smallest instance handles thousands of
firms at that rate. In order, if it ever matters:

1. Indexes already on `well_id`; add a materialised daily summary per well if dashboards slow.
2. Cache the dashboard per well, invalidated on report sync (`revalidateTag`).
3. Move `lib/drilling` into a background worker for portfolio-wide reports.
4. A separate ingest service (and gRPC there, see DECISIONS.md) only if live rig data (WITSML)
   comes into scope.
