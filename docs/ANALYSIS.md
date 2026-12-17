# Systems analysis

What the product must do, for whom, and whether it is feasible on a zero budget.
Source: the v1 scope (Drilling Operations Tracker: Scope, 27 Nov 2026), read as an analyst.

## 1. Problem

A well engineering team tracks each well day by day in Excel: the daily drilling report
(DDR), a non-productive time (NPT) log, rate of penetration (ROP) and a planned-vs-actual
depth curve. The current system's weaknesses:

| Weakness of the Excel workbook | Effect on the business |
| --- | --- |
| One file emailed between rig and office | Versions fork; the office reads yesterday's copy |
| Charts redrawn by hand | Planned vs actual and NPT summaries lag the reports by days |
| No validation | Activity hours that don't total 24, depth going backwards, typos in vendor names that split NPT totals |
| NPT attribution is free text | Hard to hold a vendor to account, or to back a contract claim |
| Rig connection is poor | Engineers type into the sheet offline anyway; the problem is getting it to the office |

**Value statement:** NPT is commonly cited at 10–20% of rig time, and a rig day costs tens of
thousands of dollars, so attributing NPT to vendors quickly and seeing the finish date move
early is worth far more than the tool costs. That is the pitch, in one line.

## 2. Stakeholders

| Stakeholder | Role in the system | What they need |
| --- | --- | --- |
| Wellsite drilling engineer | Enters the DDR (primary data source) | Fast form on a phone, works offline, no double entry |
| Office well engineer / asset manager | Reads, exports, reviews NPT with contractors | Live dashboard, NPT by vendor, Excel/PDF exports |
| Company admin (new, see §6) | Adds users and wells | Invite users, set roles |
| Drilling contractor / service vendors | Indirect: NPT is attributed to them | Fair, auditable attribution |
| Client / regulator | Indirect: receives DDRs | DDR in the format they expect (open question) |
| Pilot sponsor (champion inside the first firm) | Sponsor and tester | A credible demo on realistic numbers |

## 3. Functional requirements (v1)

| ID | Requirement | Priority |
| --- | --- | --- |
| F1 | Create a well with hole sections and a planned days-vs-depth curve; paste the curve from Excel | Must |
| F2 | Enter one DDR per well per day: depth at 06:00, footage, activity lines by code, bit/BHA, mud weight, losses, remarks | Must |
| F3 | Warn when activity lines don't total 24 h | Must |
| F4 | Log NPT events (start, end, hours, category, vendor); an NPT activity line opens the NPT fields inline | Must |
| F5 | Save a DDR offline and sync it when the connection returns, with visible "Saved offline / Synced" status | Must |
| F6 | Dashboard: planned vs actual chart, depth and day summary, lookahead finish date, NPT by vendor and category, ROP by section | Must |
| F7 | Every chart has a table of the same numbers | Must |
| F8 | Export all DDRs and NPT to Excel; one-page printable DDR | Must |
| F9 | Import a day's sheet from CSV (fallback entry route) | Should |
| F10 | Email + password login per company; roles Engineer and Viewer; magic-link fallback | Must |
| F11 | Public demo with a realistic well, no login | Must (for the pitch) |

## 4. Non-functional requirements

| ID | Quality | Target | How the design meets it |
| --- | --- | --- | --- |
| N1 | Usability | DDR entered in < 10 min on a phone | One screen, defaults carried from yesterday, numeric keyboards |
| N2 | Availability for data entry | Entry never blocked by connectivity | IndexedDB queue on the device; server is not on the critical path |
| N3 | Data isolation | A firm never sees another's wells | Postgres Row Level Security on every table, composite FKs |
| N4 | Integrity | No duplicate or lost reports on resync | Device-generated UUIDs, idempotent upsert, newer-edit-wins |
| N5 | Correctness | Derived numbers always match the DDRs | Derived values computed, never stored; unit tests on every formula |
| N6 | Performance | Dashboard < 2 s on 3G | Data per well is small (≤ 100 reports); server-side compute, static demo |
| N7 | Cost | $0/month until a paying client | Free tiers only (see ARCHITECTURE.md §7) |
| N8 | Maintainability | One developer can run it | One deployable, one language (TypeScript), one database |
| N9 | Portability | Firm can leave with its data | Excel export; plain Postgres schema |

## 5. Feasibility

- **Technical:** high. The problem is CRUD plus a handful of formulas over small data. The
  hardest part is offline sync, which is contained by keeping one writer per report (the
  wellsite engineer) and making the write idempotent.
- **Economic:** $0 to build and host the pilot. Costs appear only with a paying client:
  Vercel Pro ($20/mo, because Hobby is non-commercial) and Supabase Pro ($25/mo, for daily
  backups and no auto-pause). One client at even a modest licence covers both.
- **Operational:** the users already think in DDRs; the form mirrors the sheet they fill in.
  The Excel import and export mean nobody has to abandon their workbook on day one.
- **Schedule:** the original target (3 Dec 2026) has passed, and the plan was redrawn around a later v1.

## 6. Gaps found in the scope, and how v1 handles them

| Gap | Resolution |
| --- | --- |
| Nobody can add users or wells: only Engineer and Viewer roles exist | Added an **admin** role. The first user of a company becomes its admin (`bootstrap_company`) |
| Two engineers could file the same day's DDR offline | `unique (well_id, report_date)`; the second sync is rejected and shown as a conflict to resolve |
| An NPT line in the DDR and an NPT event could double count | Rule: events are the record; NPT lines not covered by an event count as "unclassified" until someone logs the event (tested) |
| Feet or metres, 06:00 or midnight (open question for the pilot team) | Feet and 06:00 stored, as scoped; a company unit setting can convert at display time later without a migration of history |
| No audit trail of edits | v1.1: an `audit_log` table filled by triggers. Contractors will dispute NPT attribution, so this matters for the second customer |
| Lookahead method unspecified | Plan-scaled lookahead (ARCHITECTURE.md §5): keeps the plan's flat time, falls back to the plan with < 3 reports |
| DDR may be revised after sync | Allowed for the author; newer device edit wins; audit trail (above) records it |

## 7. Use cases (v1)

1. **File the daily report.** Engineer opens the well → New report (prefilled from yesterday)
   → enters depth, lines, NPT → Save. Saved locally at once; synced when online.
2. **Review the well.** Office engineer opens the dashboard → sees days behind plan,
   projected finish, NPT leaders → exports Excel for the weekly contractor meeting.
3. **Set up a well.** Admin creates the well and sections → pastes the plan from Excel → fixes
   any lines the parser rejected.
4. **Recover from a failed form.** Engineer imports the day's CSV; or logs NPT as an activity
   line and reclassifies it later.
