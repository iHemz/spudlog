# Pilot guide

For a well engineering team trying Spudlog on a real well for two weeks. It takes about 20
minutes to set up, and nothing needs installing.

## 1. Look first (2 minutes)

[spudlog.williamsab.dev/demo](https://spudlog.williamsab.dev/demo) is a fictional land well, 14
days in. Click any report date in the table to see the printed DDR. Its costs are at
[/demo/costs](https://spudlog.williamsab.dev/demo/costs), and its pipe stock and casing tally at
[/demo/tubulars](https://spudlog.williamsab.dev/demo/tubulars).

## 2. Set up (15 minutes, office, with signal)

1. Go to [spudlog.williamsab.dev](https://spudlog.williamsab.dev), choose **Create account**, and
   confirm the email. Enter your company name: you become its admin.
2. **+ New well**: name, field, rig, spud date, planned TD, and the hole sections.
3. Copy the **day** and **depth** columns of the planned curve from your Excel plan and paste
   them in. The preview shows what was read.
4. **Team → Invite someone**: enter a colleague's email and role (engineer at the wellsite,
   viewer for managers) and send them the link it gives you, by WhatsApp or email. They sign up
   with that address and land in your company. The link works once, for 14 days.
5. If the well is already drilling, open **All reports → Import CSV**, download the template, and
   bring in the earlier days. The preview checks each day before anything is saved.

## 3. Daily, at the wellsite (under 10 minutes)

1. **Add Spudlog to the home screen** and open it from there from now on. On an iPhone: Safari
   → Share → **Add to Home Screen**; on Android: Chrome → ⋮ → **Add to Home screen**. This
   matters: Safari can clear a website's stored data after about a week without use, and a
   home-screen app keeps it, including reports still waiting to send. On an iPhone the
   home-screen app has its own storage, so sign in once more inside it.
2. With signal, open **Wells** and wait for the line under the wells to read
   **✓ Ready offline**. From then on it opens with no signal. If it shows **!**, tap it for
   the reason (a private tab, for example).
3. **+ New daily report**: the date, section, mud weight and BHA are filled in from yesterday.
   Enter the 06:00 depth and the activity lines; the badge turns green at 24 h. Mark NPT lines
   with their cause and vendor.
4. **Save report**. With no signal it says *Saved on this device*; the badge in the header shows
   it waiting and sends it when the signal returns. Nothing is lost if the phone is closed.

## 4. Office

- The well page: depth vs plan, days behind or ahead, projected finish, NPT by vendor and cause,
  ROP by section. Every chart has the same numbers as a table.
- **All reports**: each day's footage, ROP, NPT and hours; print any day as a DDR.
- **Download Excel**: summary, daily reports, activities, NPT, ROP by section, plan vs actual.

## 5. Costs (the cost controller, or the engineer)

Invite the cost controller with the **cost** role: they edit costs and read the drilling data.
Admins and engineers can edit costs too. On a well, open **Costs**.

1. **Set up the AFE**: the approved budget by bucket (rig, mud, cement…), split by hole section
   where your AFE does, in naira or dollars. Paste it from Excel. Enter the exchange rate if any
   line is in dollars, and the warning level (90% by default).
2. **Contracts**: add each vendor once, then their rates on this well: day rate, standby rate,
   and named unit rates such as "rig move".
3. **Fill from DDRs**: each report day becomes day-rate and standby costs on those contracts.
   NPT is charged at standby; NPT caused by the contract's own vendor isn't charged. Run it
   again whenever reports change; invoiced lines are never touched.
4. **Import statement**: paste or upload a vendor's statement. Each row is checked against the
   contract before it's saved, and tickets already recorded are skipped. A day on the vendor's
   ticket replaces the DDR estimate for that day.
5. **Ticket check**: wrong rates, days outside the contract, duplicates, and charges the daily
   report doesn't support, such as a full day billed when the rig was down on its own fault.
6. **Overview** and **Cash plan**: spend against the AFE with flags, the estimated final cost,
   and cash out by month. **Cost report** prints it; **Excel** downloads it.

## 6. Pipe and running tally (the materials coordinator, or the engineer)

Invite the materials coordinator with the **materials** role: they edit pipe and read the
drilling data. Admins and engineers can edit pipe too. Open **Tubulars** from the top menu.

1. **Catalogue**: each casing and tubing item once (size, weight, grade, connection, range),
   plus shoes, collars and pups. Type the description as it's written in your sheet and Spudlog
   reads it; near-duplicates are flagged.
2. **Stock**: paste the yard's stock sheet to count what's there, then record each receipt,
   transfer to a well, return, inspection and scrapping. Stock at each location is worked out
   from those movements.
3. **Tally**: on a well, open **Tallies**, then **+ New tally**. Enter each joint's measured length as it is
   tallied on the rack; it works offline and saves on the phone. It shows every joint's depth,
   where the float collar lands and what is left to run. **Space-out** picks the pups to land the
   hanger. **Mark as run** takes the joints out of the well's stock.
4. **Needs**: the joints each well or hole section needs (**Suggest** works it out from the
   section depth). The shortage list says what to send from the yard and what to order.
5. **Excel** downloads the stock workbook and each tally; the tally also prints, with sign-off
   lines.

## Limits during the pilot

- Depth is in **feet**, the report day runs **06:00 to 06:00**, and activity codes and NPT causes
  are a fixed list (drilling, tripping, casing, cementing, circulating, NPT, other). Your team's
  own codes come after the pilot.
- The site counts anonymous page views (Vercel Web Analytics: no cookies, nothing that
  identifies a person). I also look at how many days have a report, to see how the pilot is
  going; the reports themselves stay private to your company.
- It runs on free hosting: the data lives in a Supabase database in London, and the app on
  Vercel. Use the real numbers but feel free to rename the well, the field and the vendors.
- Costs: the buckets are a fixed list, there is one exchange rate per well, unpaid costs are
  assumed due 30 days after the cost, and there are no invoice approvals or AFE supplements yet.
- Pipe: counted in joints (feet for the tally), one tally per string, no joint-by-joint
  serial numbers, inspection certificates or vendor purchase orders yet.

## What I'd like to learn

- Which activity codes and NPT categories does your team actually use?
- Is depth reported at 06:00 or midnight, in feet or metres?
- What must the DDR export look like for your client or the regulator?
- Could you share a blank or anonymised DDR and NPT sheet, so imports match yours?
- Where did the form slow you down at the wellsite?
- Which cost buckets does your AFE use, and does it split them by hole section?
- How are standby and NPT charged in your rig contract, and is the rig's own breakdown zero rate
  (after how many hours)?
- When does a cost count as committed, and what are your payment terms?
- Could you share a blank or anonymised AFE and cost tracker, so imports match yours?
- How does your yard's stock sheet and your running tally look? A blank or anonymised copy of
  each would let the imports and exports match yours.
- Do you track pipe by joint serial number or heat, and who signs the tally?
