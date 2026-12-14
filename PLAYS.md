# Spudlog: plays

**What it is:** a web app that replaces the Excel workbooks a well engineering team uses to
track a well: daily drilling reports, NPT, ROP and planned vs actual depth, with offline entry
from the rig and a dashboard that updates itself.
**Stage:** building v1. Public demo dashboard working; login, DDR form and offline sync next
(docs/ROADMAP.md, target 22 Dec 2026).

**How to use:** do the next unchecked step of a play, then update its status.

---

## Product play: the first pilot

**Thesis.** NPT is the largest controllable cost on a well, and today it is attributed in a
spreadsheet days after the fact. Make the DDR faster to file than the Excel sheet, and the NPT
by vendor and the moving finish date come free. The operator pays for the NPT conversation
with contractors, not for the form.

**ICP.** Drilling and well engineering teams at Nigerian indigenous operators and marginal-field
companies running 1–10 land or swamp wells, still on Excel, too small for the big vendor suites.
Then oilfield services firms that file DDRs for their clients.

**Wedge → expansion.** DDR + NPT tracker (v1) → cost and AFE tracking (tool 2) → OCTG inventory
(tool 3). Same login, same wells, one subscription.

**Pricing (to test with Victor, not to quote yet).** Free pilot on one well for 30 days, then a
flat price per active well per month, so the operator pays only while rigs are running.

**Proof points for the pitch.**
- Live demo link, no login: a 9,500 ft well, 1.6 days behind plan, NPT led by the rig contractor
- Their own Excel plan pasted in during the meeting
- A DDR filed on a phone in airplane mode, then synced
- Each firm's data isolated in the database itself (row-level security, tested)

**Steps**
- [ ] Ship v1 to Vercel (ROADMAP day 6)
- [ ] Send Victor the demo link and the five open questions
- [ ] Get a blank or anonymised DDR and NPT sheet; adjust codes and import
- [ ] Run one real well's numbers through it with Victor, names removed
- [ ] Write a one-page case study from that well (hours saved, NPT found)
- [ ] Ask Victor for one introduction to the person who owns the DDR process

## Career play: portfolio

**Story.** "I analysed a real engineering team's Excel process, designed the system (requirements,
data model, offline sync, tenancy in the database) and shipped it on a $0 budget." It shows
domain knowledge (mechanical/oil and gas) joined to software engineering, which few candidates
can show.

**Artifacts to show.** The live demo; docs/ANALYSIS.md and docs/ARCHITECTURE.md as the
systems-analysis and design sample; ADR-001 (REST over GraphQL, gRPC, tRPC) as the judgement
sample; the PGlite RLS tests as the security sample.

**Steps**
- [ ] Make the GitHub repo public with screenshots in the README
- [ ] Add Spudlog to the portfolio site with the demo link
- [ ] LinkedIn post: "What a daily drilling report taught me about offline-first design"
