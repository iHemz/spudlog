# Decisions

Short architecture decision records: what was decided, why, and what would change it.

## ADR-001: REST, not GraphQL, gRPC or tRPC

**Decision.** The app has two kinds of traffic, and they get different treatment:

- **Pages read through Server Components**, which query Postgres directly (with RLS) and
  compute the dashboard on the server. No API hop and no client-side data fetching for reads.
- **Everything that crosses a boundary is a versioned REST API under `/api/v1`**: the offline
  sync queue, Excel/CSV exports and imports, and future integrations with an operator's
  systems. JSON, request and response validated with Zod, documented as OpenAPI.

**Why REST here.**

| Option | Fit for this product |
| --- | --- |
| **REST** | Every client can call it: the offline queue, a script in the operator's IT team, Power BI, Excel's "Get data from web". Idempotent `PUT`/upsert semantics are exactly what offline sync needs. HTTP caching works on exports. Plain to document (OpenAPI) and to secure. |
| GraphQL | Shines when many clients need different slices of a large graph. Here there are a handful of fixed screens over a small, flat model. It would add a schema layer, resolvers, N+1 risk and harder HTTP caching, for flexibility nobody needs. |
| gRPC | Built for service-to-service traffic. Browsers can't call it without a grpc-web proxy, which is one more thing to host and break on a rig's link. Right tool only for a future high-rate sensor ingest service (WITSML), between servers. |
| tRPC | Excellent type safety, but only for TypeScript clients in the same repo, and Server Components and Server Actions already give the app typed calls. It offers no contract an operator's IT team or another language can use, which is the point of the external API. |

**Scalability and efficiency.** Request volume is small (one DDR per rig per day), so the
protocol is not the bottleneck at any realistic scale. What matters is fewer round trips (the
dashboard is computed in one server render, not assembled from many API calls) and payload
size on a poor link (the sync sends one report at a time, and only on change).

**For the portfolio.** "Designed a versioned REST API with an OpenAPI contract and idempotent
offline sync, kept GraphQL, gRPC and tRPC out on purpose" shows judgement, which is a senior
signal. REST and OpenAPI are also the skills most job descriptions ask for. Knowing where gRPC
*would* fit (a WITSML ingest service) is the better interview answer than using it everywhere.

**Revisit if** a third-party developer ecosystem wants flexible queries (consider GraphQL over
the same domain module), or live rig data comes into scope (gRPC or MQTT for that ingest
service only).

## ADR-002: One Next.js app, no separate backend

Next.js serves the UI, the REST API and the server-side computation. A separate Python or Node
service would double the deployables, the free-tier limits to track and the CI pipelines, with
no requirement that needs it. The domain logic lives in `src/lib/drilling`, free of framework
code, so it can be lifted out if a separate service is ever needed.

## ADR-003: Supabase for Postgres, Auth and RLS

One free service gives a real Postgres, authentication with magic links, and row-level security
for multi-tenancy. Tenancy enforced in the database is safer than tenancy enforced in app code,
and it is a strong point in a pitch to an operator's IT security review. The schema is plain
SQL, so moving to any Postgres host (Neon, RDS, an operator's own server) is a dump and restore;
only Auth would need replacing.

## ADR-004: Compute derived numbers, never store them

ROP, cumulative days, NPT totals and the lookahead are pure functions of the reports. Storing
them would let them drift from the source (an edited DDR, a reclassified NPT event). Computing
them costs milliseconds at this data size, and it puts every formula in one unit-tested module.

## ADR-005: Offline with an IndexedDB queue and device-generated ids

The engineer's report is saved on the device first, then replayed to the server. Ids are
UUIDs made on the device, so a replay is idempotent; the server upsert runs in one transaction
and keeps the newer edit. A full offline-first database (PouchDB, RxDB, PowerSync) was rejected:
each report has one author, so conflicts are rare and a simple rule resolves them, and those
tools add weight or a paid sync service.

As built: `src/lib/offline` keeps an outbox in IndexedDB, keyed by report id, and sends it to
`POST /api/v1/sync/reports` on save, on reconnect, when the tab returns, and every minute
while anything waits. Each report comes back `created`, `updated`, `stale` (a replay),
`conflict` (a newer edit won; the device copy is kept and flagged) or `rejected` (kept and
flagged with the reasons). The report checks also run on the device, so most mistakes are
caught before anything is queued. Running tallies use the same outbox and rules through
`POST /api/v1/sync/tallies` (entries carry `kind: "tally"`; older entries with no kind are
reports).

Opening the app with no signal: `public/sw.js`, a hand-written service worker (no library, no
build step). Pages are network-first with the last copy as fallback, hashed static files are
cache-first, and the API is never cached. Opening the wells list with signal saves every well
and its report form on the device. Cached pages hold company data, so sign-out clears them. A
new report's id is made on the device, so a form opened from the cache never reuses one.

## ADR-006: Vitest instead of Jest

The scope named Jest. Vitest has the same `describe/it/expect` API, runs TypeScript with no
Babel config, is several times faster, and is what the other projects in this portfolio use.
Playwright stays for the end-to-end test of the report form.

## ADR-007: Feet and 06:00 as stored units

Depth is stored in feet and the report day runs 06:00 to 06:00, as scoped. If the pilot team
reports in metres or at midnight, the conversion is a display setting per company; history does
not need migrating. (Open question in the scope.)

## ADR-008: Static public demo

`/demo` renders the dashboard from an in-code demo well at build time: no login, no database.
The pitch link loads instantly and still works if the free database has paused. The same demo
data seeds the database (`pnpm db:seed`), so the demo and the real app tell the same story.

## ADR-009: Costs in the same app, with a Cost role

The AFE cost tracker lives inside Spudlog rather than as a separate tool: it needs the same
wells, hole sections, logins and daily reports, and "Fill from DDRs" turns each report day into
rig and service costs without typing them twice.

- **Roles.** A new `cost` role edits AFEs, vendors, contracts and cost lines and only reads the
  drilling data; admins and engineers edit both; viewers read. RLS enforces it
  (`can_write()` for drilling, `can_write_costs()` for costs), and `src/lib/auth/roles.ts`
  mirrors it for what pages offer.
- **Amounts.** A cost line's amount is `quantity × rate`, a generated column, so it can't drift
  from its inputs. Committed, actual, variance and the cash plan are computed on read (ADR-004).
- **Currency.** Naira by default; a line or budget may be in USD and converts at one exchange
  rate per well (`well_settings`). A rate per line or per month waits for pilot feedback.
- **Buckets.** A fixed list (rig, drilling services, mud, cement, casing and tubulars,
  logistics, security and community, contingency, other), like activity codes, until operators'
  own lists arrive.
- **Contracts carry a bucket**, so a rig's day rate lands in "rig" when filled from a DDR; cost
  lines carry a `rate_item` (day, standby, or a unit rate's name) so the ticket check compares
  like with like.
- **Saving an AFE replaces it** (`save_afe`): the setup screen edits the whole table, so one
  transaction deletes and inserts, with the settings alongside.
- **Fill from DDRs** (`src/lib/costs/fillFromDdrs.ts`) charges each report's 24 hours on every
  contract with a day or standby rate that covers the date: NPT hours (the report's NPT lines,
  or its NPT events if they log more) at the standby rate, or the day rate when there is none;
  the rest at the day rate. NPT whose event names the contract's own vendor is zero rate, as
  for a rig's own breakdown. Filling again leaves unchanged days alone, replaces changed ones,
  and never touches lines once invoiced or paid. These are defaults until the pilot team says how its
  contracts charge standby, repair time and moves.
- **Quantities to 8 decimals**, so hours charged as days stay exact to the cent
  (20 h of $18,000 is $15,000.00, not $14,999.40).
- **Spend** is every cost line, whatever its status: committed, invoiced and paid are stages of
  the same money. A bucket is flagged near budget from the well's warning level (default 90%),
  over past 100%, and "no budget" when it has spend but no AFE line.
- **The ticket check** compares vendor charges with the contract (rate, dates), with each other
  (the same ticket line twice) and with the DDR: day and standby charges may not exceed what the
  day's report supports under the Fill from DDRs rules. A day both filled from the DDR and
  charged on the vendor's ticket is flagged as counted twice; the ticket wins, and Fill from
  DDRs no longer fills days the vendor's ticket already charges.
- **Section spend** is compared only within the buckets the AFE splits by section: rig lines
  filled from DDRs carry a section too, but have no section budget to measure against.
- **The cash plan** puts paid costs in the month of the cost (there is no payment date yet) and
  unpaid ones 30 days after it. The forecast runs day-rate contracts from the last report to the
  lookahead's projected finish; estimated final cost is spend plus that forecast. Other future
  costs count once entered as committed lines.
- **One `costReport`** (`src/lib/costs/report.ts`) feeds the screens, the Excel export and the
  printable report, so they always agree. The public demo has costs too (`/demo/costs`), from
  `demoCosts()`, which `pnpm db:seed` also loads.

## ADR-010: Tubulars in the same app, with a Materials role and warn-don't-block checks

The OCTG and tally manager lives inside Spudlog for the same reason as costs (ADR-009): tallies
belong to wells and hole sections, and the same people log in.

- **Roles.** A new `materials` role keeps the catalogue, moves stock and builds tallies, and only
  reads drilling data and costs. Admins and engineers can do the same; cost users and viewers
  read. RLS enforces it with `can_write_tubulars()`.
- **One name per item.** The app builds `standard_name` from the fields
  (`9-5/8" 47 lb/ft L80 BTC casing, R3`), spelling grades and API connections one way, and a
  case- and space-insensitive unique index refuses a second copy. An item with only a
  description is the free-text fallback.
- **Checks warn; only duplicates block.** A grade API 5CT doesn't list, a size that isn't an API
  size, or a weight that implies an impossible wall is saved with a warning and listed for
  cleanup, so a wrong check never stops entry. The weight check solves the wall from
  `w = 10.69 (D − t) t` and flags pipe thinner than 70 diameters per wall (the thinnest API
  casing is about 46), or thicker than a quarter of the diameter. It doesn't compare with a list
  of API weights: published tables disagree, and operators run non-API weights.
- **Stock is computed.** Movements (receipt, transfer, return, reject, correction, run) are the
  record; stock at a location is their sum (ADR-004). A correction needs a reason, and a tally
  marked run records its own movement out of the well's stock.
- **Tests.** The scope says Jest; the project uses Vitest (ADR-006), with the same assertions.
- **Stock sheet import.** Each row becomes an opening-stock correction (so it's in the log, with
  a reason) at its location. Items are matched by standard name, read from one cell when the
  sheet writes them that way (`9-5/8" 47# L-80 BTC`), or added as free text for cleanup;
  unknown places become yards, or the well's location when the name is a well's.
- **Well locations** are made the first time pipe goes to a well, so nobody sets them up.
- **Low stock** is casing or tubing with fewer joints in the yards than a threshold set on the
  screen (10 by default); below zero anywhere means a missing or doubled movement. Shortages
  against each well's needs come with string needs (day 5).
- **Tally orientation.** Lines are in running order: the first goes in the hole first and sits
  at the shoe. Depths are worked out from the target shoe depth upwards, so the tally reads
  the way the rig runs it; "left to run" is the gap between the top of the string and the
  hanger depth (0 when landed at the rotary).
- **Tallies save themselves.** Every valid change is kept on the device within a second and
  sent with the outbox; a tally with errors isn't kept until they're fixed, so the server is
  never sent a version it would refuse.
- **Running a tally** is online only and atomic (`run_tally`): one `run` movement per item
  takes its pieces off the well's stock, and the tally locks. Reopening deletes those
  movements. Every joint and pup needs an item first, so stock is never silently wrong.
- **Space-out** is planned, never done silently. The shoe may land up to a tolerance above
  its target (2 ft by default, set on the screen), never below it. Pups must match the main
  joints' size and connection; the well's own pups come first, then API 5CT lengths (2 to
  20 ft) to order. A string that's too long leaves up to two joints on the rack, never from
  the shoe track. Applied pups go in at their nominal length, just below the top joint, with
  a note to measure them.
- **Needs and shortages.** A well's need for an item is covered by what is at the well and
  what has already been run there; the rest is to send, and what the yards can't supply is to
  order. Stock at vendors (inspection) and below-zero counts are not counted as available.
  The suggested joints are the section depth from surface over the middle of the item's API
  range, plus 5% spare; a liner or tieback is entered by hand.
