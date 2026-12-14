# Setting up Supabase

About 10 minutes, all on the free plan. You need this for sign-in and real wells; the
`/demo` page works without it.

## 1. Create the project

1. Sign up at [supabase.com](https://supabase.com) (signing in with GitHub is quickest).
2. **New project**. Name: `spudlog`. Region: **London (eu-west-2)**, the closest to Nigeria.
   Generate a database password and keep it in your password manager: the app doesn't need
   it, but the Supabase CLI does if you use it later.
3. Wait a minute or two for the project to start.

## 2. Create the tables

1. Open **SQL Editor** → **New query**.
2. Run each file in [`supabase/migrations/`](../supabase/migrations/) in filename order: paste
   the whole file, click **Run**, and expect "Success. No rows returned".
   - `20261214000000_init.sql`: tables, RLS policies, functions
   - `20261215000000_grants.sql`: which API roles may use the tables (new projects grant nothing by default)
3. Check **Table Editor**: eight tables, each marked with RLS enabled.

Later migrations are applied the same way. Each one runs once; don't rerun old files.

## 3. Point sign-in emails at the app

**Authentication** → **URL Configuration**:

- **Site URL:** `http://localhost:3000`
- **Redirect URLs:** add `http://localhost:3000/**`

For the live app, also add `https://spudlog.williamsab.dev/**` and
`https://spudlog.vercel.app/**`, and make `https://spudlog.williamsab.dev` the Site URL so
emails link to the live site.

## 4. Give the app its keys

**Project Settings** → **API Keys** (and **Data API** for the project URL). In the project
folder, copy `.env.example` to `.env.local` (or `.env`) and fill in:

| Variable | Where it comes from |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Project URL, `https://<ref>.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Publishable key, `sb_publishable_…` (older projects: anon key) |
| `SUPABASE_SECRET_KEY` | Secret key, `sb_secret_…` (older: service_role key). Only the seed script uses it |

`.env.local` is git-ignored. Never paste the secret key into chat, an issue or the browser.

## 5. Try it

```bash
pnpm dev
```

1. Open http://localhost:3000/login → **Create account**.
2. Open the confirmation email and click the link. You land on **Set up your company**.
3. Enter a company name. You arrive at **Wells**, as the company's admin.

To see the demo well inside the app, run `pnpm db:seed you@example.com` with the email you
signed up with. Note that this moves your user into the "Demo Drilling Co." company.

## Limits to know about

- **Emails.** Supabase's built-in email sender only delivers to members of your Supabase
  organisation (you), and only a few an hour. That's fine for testing alone. Before Victor
  or anyone else signs up, either connect a free SMTP sender (Resend: 3,000 emails a month
  free) under **Authentication → Emails → SMTP settings**, or turn off **Confirm email** under
  **Authentication → Sign In / Providers → Email** for the pilot.
- **Pausing.** A free project pauses after 7 days without activity. Restore it from the
  dashboard; nothing is lost. A weekly keep-alive job is on the roadmap.
