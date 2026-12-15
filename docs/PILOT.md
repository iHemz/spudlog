# Pilot guide

For a well engineering team trying Spudlog on a real well for two weeks. It takes about 20
minutes to set up, and nothing needs installing.

## 1. Look first (2 minutes)

[spudlog.williamsab.dev/demo](https://spudlog.williamsab.dev/demo) is a fictional land well, 14
days in. Click any report date in the table to see the printed DDR.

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

## Limits during the pilot

- Depth is in **feet**, the report day runs **06:00 to 06:00**, and activity codes and NPT causes
  are a fixed list (drilling, tripping, casing, cementing, circulating, NPT, other). Your team's
  own codes come after the pilot.
- The site counts anonymous page views (Vercel Web Analytics: no cookies, nothing that
  identifies a person). I also look at how many days have a report, to see how the pilot is
  going; the reports themselves stay private to your company.
- It runs on free hosting: the data lives in a Supabase database in London, and the app on
  Vercel. Use the real numbers but feel free to rename the well, the field and the vendors.

## What I'd like to learn

- Which activity codes and NPT categories does your team actually use?
- Is depth reported at 06:00 or midnight, in feet or metres?
- What must the DDR export look like for your client or the regulator?
- Could you share a blank or anonymised DDR and NPT sheet, so imports match yours?
- Where did the form slow you down at the wellsite?
