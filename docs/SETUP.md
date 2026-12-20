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

- **Emails.** Supabase's built-in sender only delivers to your own Supabase organisation, a
  few an hour. Connect Resend (below) before anyone else signs up.
- **Pausing.** A free project pauses after 7 days without activity. Restore it from the
  dashboard; nothing is lost. A weekly keep-alive job is planned.

## Sending email through Resend (free)

Resend's free plan sends 3,000 emails a month (100 a day) from one domain. The domain's DNS
is on Vercel, so records are added under **Vercel → Domains → williamsab.dev**.

1. **Resend → Domains → Add domain:** `williamsab.dev`. Resend lists the records to add:
   an MX and a TXT (SPF) on `send`, and a TXT (DKIM) on `resend._domainkey`. Add each one in
   Vercel exactly as shown, then press **Verify** in Resend. These sit on the `send`
   subdomain, so they don't clash with receiving mail on the root domain.
2. Add a DMARC record in Vercel: TXT, name `_dmarc`, value `v=DMARC1; p=none;`. Gmail and
   Outlook trust mail more when one exists.
3. **Resend → API Keys → Create:** permission "Sending access", domain `williamsab.dev`.
   Copy the key once; it goes straight into Supabase and nowhere else.
4. **Supabase → Authentication → Emails → SMTP settings → Enable custom SMTP:**

   | Field | Value |
   | --- | --- |
   | Sender email | `no-reply@williamsab.dev` |
   | Sender name | `Spudlog` |
   | Host | `smtp.resend.com` |
   | Port | `465` |
   | Username | `resend` |
   | Password | the Resend API key |

5. **Supabase → Authentication → Rate Limits:** emails per hour defaults to 30 with custom
   SMTP. Keep it at or under Resend's 100 a day.

6. **Supabase → Authentication → Emails → Templates:** Spudlog sends two of them. Replace
   Supabase's default wording with the text below. Copy the button link exactly:

   ```
   {{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=email
   ```

   It opens `https://spudlog.williamsab.dev/auth/confirm?next=…` directly, and that page signs
   the user in with the token. Supabase's default `{{ .ConfirmationURL }}` points at the
   project's `supabase.co` address instead. Spam filters distrust a short email from
   `williamsab.dev` whose only button opens another domain, so that link sends more mail to
   spam. This link also works when it is opened on a different device or browser from the
   one that asked for it. `{{ .RedirectTo }}` is only used if it matches a Redirect URL from
   step 3, so keep `https://spudlog.williamsab.dev/**` in that list.

   **Confirm signup.** Subject: `Confirm your Spudlog account`

   ```html
   <h2 style="font-family:sans-serif">Confirm your Spudlog account</h2>
   <p style="font-family:sans-serif">Someone signed up for Spudlog with {{ .Email }}.
   If it was you, confirm your email to finish setting up your account.</p>
   <p><a href="{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=email"
     style="font-family:sans-serif;background:#ea580c;color:#fff;padding:10px 16px;border-radius:6px;text-decoration:none">
     Confirm my email</a></p>
   <p style="font-family:sans-serif;color:#64748b;font-size:13px">If you didn't sign up,
   ignore this email. No account is created until the link is used.</p>
   ```

   **Magic Link.** Subject: `Your Spudlog sign-in link`

   ```html
   <h2 style="font-family:sans-serif">Sign in to Spudlog</h2>
   <p style="font-family:sans-serif">Use this link to sign in as {{ .Email }}.
   It works once and expires after an hour.</p>
   <p><a href="{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=email"
     style="font-family:sans-serif;background:#ea580c;color:#fff;padding:10px 16px;border-radius:6px;text-decoration:none">
     Sign in</a></p>
   <p style="font-family:sans-serif;color:#64748b;font-size:13px">If you didn't ask to
   sign in, ignore this email. Nobody can get in without the link.</p>
   ```

   The other templates (invite, change email, reset password) are not used: colleagues join
   by an invite link from the app, and there is no password reset yet.
7. **Test it.** On the live site, create an account with an email address you can open
   (a second address of your own works). Check that:
   - the email arrives within a minute, from `Spudlog <no-reply@williamsab.dev>`, and not
     in spam
   - the button opens `https://spudlog.williamsab.dev` and lands on **Set up your company**
   - **Resend → Emails** lists it as delivered

   Then sign out and use **Email me a link** on the login page to check the magic link the
   same way. If an email doesn't arrive, **Supabase → Logs → Auth** shows the SMTP error.
   The test account can be deleted under **Supabase → Authentication → Users**.

### Receiving mail at the domain

Resend only sends. For an address such as `spudlog@williamsab.dev` to reach a personal inbox,
the root domain needs MX records from a forwarding service. ImprovMX's free plan forwards
for one domain: add the domain there, then in Vercel add MX `mx1.improvmx.com` (priority 10)
and `mx2.improvmx.com` (priority 20), and the SPF TXT on the root:
`v=spf1 include:spf.improvmx.com ~all`.

## Adding a colleague to a company

Admins invite from **Team** in the app. If someone signed up without the link and stopped at
**Set up your company**, you can also add them from the project folder:

```bash
pnpm db:add-member colleague@example.com you@example.com engineer   # or viewer, admin
```

## Watching a pilot

- **Page views:** Vercel → the project → **Analytics** → Enable (once). Anonymous, no cookies;
  the `<Analytics />` component in the root layout sends only on Vercel deployments.
- **Is the DDR filed every day:** `pnpm db:stats` (or `pnpm db:stats Demo` for one company)
  prints, per well, days filed vs days since the first report, any gaps, who filed, and how many
  reports waited offline. It reads only, and names users, so keep its output to yourself.
