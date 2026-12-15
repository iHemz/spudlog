# Spudlog vs commercial well-reporting software

How v1 compares with the enterprise tools operators already know, and what that means for
positioning and for v2. Written December 2026 from vendor pages and older datasheets: treat
competitor details as indicative and check current documentation before quoting them to a client.

## The tools

- **OpenWells** (Halliburton Landmark). Well-operations reporting across drilling, completion and
  intervention, built on Landmark's EDM database shared with their engineering applications
  (Compass, WellPlan and others). Daily operations reports with rig and AFE, an NPT analysis
  module, Crystal Reports output. A separate iPad app, OpenWells Mobile for Workovers, works
  offline for workover operations.
- **DrillOps reporting** (SLB, formerly IDS DataNet). Web-based DDR and well reporting; SLB
  claims automated reporting completes up to 95% of the DDR from an imported operational plan.
- **WellView** (Peloton) and similar well-lifecycle systems are in the same class.

All are sold as enterprise licences with configuration and training; prices are not published.

## Feature comparison

| | OpenWells / DrillOps class | Spudlog v1 |
| --- | --- | --- |
| DDR, activity lines, NPT by cause and vendor | Yes, in far more detail | Yes, the essentials |
| Planned vs actual depth, projected finish | Yes | Yes |
| Cost / AFE tracking | Yes | Yes: AFE, contracts, costs from DDRs, ticket check, cash plan |
| Casing, cementing, mud, BHA components, bit records | Detailed forms for each | BHA as text; mud weight and losses |
| HSE, incidents, personnel on board | Yes | No |
| Well design integration (EDM, Compass, WellPlan), WITSML rig data | Yes | No |
| Approval workflow, audit trail | Yes | No (audit log planned for v1.1) |
| Client and regulator report formats | Configurable | One printable DDR, Excel export |
| Phone at the wellsite, offline | Workover iPad app; desktop otherwise | Any phone browser, offline by design |
| Time to set up | Months: licences, IT, configuration, training | Minutes: sign up, paste the plan |
| Price | Enterprise licence | Free during the pilot |
| Track record, support, security certifications | Decades, global, audited | None yet |

## Where Spudlog wins

- **Setup in minutes**, no IT project: sign up, invite the team, paste the plan from Excel.
- **Phone-first and offline by design**: any phone browser, no Citrix, VPN or laptop at the rig;
  reports are saved on the device and synced when there is signal.
- **Cost**: free tiers now; a fraction of an enterprise licence later.
- **Simple enough to replace the Excel workbook** a small team already keeps.

## Where it loses

Everything a large operator's well engineering department expects from a system of record:
cost against AFE, detailed engineering data (casing, cement, mud, bits, BHA components),
approvals and audit, integration with design software and rig data, configurable regulatory
reports, and a vendor with a track record and certifications.

## Positioning

- **Not an OpenWells replacement.** A large operator already on Landmark or SLB won't switch.
- **Target:** smaller and indigenous operators, marginal-field operators and service companies
  that track wells in Excel and WhatsApp because enterprise suites cost too much and take too
  long to roll out.
- **Where a suite already exists:** Spudlog can be the quick phone-side tool or a lightweight
  dashboard beside it, not the system of record. Ask each prospect what they use today.

## What this means for v2

Gaps to close, in order of how often a prospect is likely to ask:

1. **The operator's own activity codes and NPT categories** (v1.1, from pilot feedback).
2. **Audit trail of edits**, needed as soon as a contractor disputes NPT (v1.1).
3. **Cost and AFE tracking**: daily cost against the approved AFE, by category and vendor
   (the next scope).
4. **DDR formats** that match the client's or regulator's (for Nigeria, likely NUPRC).
5. **Approvals**: the office signs off the day's report.
6. Later, only when a paying customer asks: casing and cementing records, detailed mud and bit
   records, HSE, WITSML rig data, integration with design software.

## Sources

- [Halliburton: OpenWells software](https://www.halliburton.com/en/products/digital-well-operations/openwells-software)
- [OpenWells data sheet](https://www.scribd.com/document/372746053/OpenWells-data-sheet-pdf)
- [OpenWells release notes](https://www.scribd.com/document/638207712/OpenWellsReleaseNotes)
- [OpenWells Mobile for Workovers](https://apps.apple.com/us/app/id526026850)
- [SLB: DrillOps reporting](https://www.slb.com/products-and-services/delivering-digital-at-scale/software/ids-reporting)
