# Supabase setup (cross-device sync)

Do these steps **in order** before you try to sign in. Until you do, the deployed app keeps working exactly as before, on this device only. Nothing in this repo has been applied to your Supabase project, and no command was ever run against it.

**Your existing data is safe by design:** it stays in each browser, signing in never deletes or replaces it without a visible choice and a backup file download first, and Export (Settings) remains the backup path. Still: **before your first sign-in, press Export in Settings on the phone and the desktop and keep the files.**

## 1. Apply the database migration (once)

1. Open your project at supabase.com, then **SQL Editor**, **New query**.
2. Paste the whole contents of `supabase/migrations/20261123000000_init_snag_schema.sql` and press **Run**. It should finish with "Success. No rows returned".
3. **Table Editor**: you should see seven tables: `lists`, `products`, `price_observations`, `price_checks`, `purchases`, `tasks`, `settings`, each marked with the RLS (row level security) badge.

(With the Supabase CLI instead: `supabase link --project-ref <ref>` then `supabase db push`. The SQL editor is simpler.)

The migration enables and forces RLS on every table, writes owner-only policies explicitly, revokes everything from `anon` and `public`, and grants only what the signed-in user needs. It does not rely on "enable RLS automatically" or "grant API access automatically".

## 2. Turn on email sign-in

1. **Authentication → Sign In / Providers → Email**: enable it. Leave **Confirm email** on. You do not need passwords; Snag uses a one-time email link.
2. **Authentication → URL Configuration**:
   - **Site URL**: `https://snag-ten-fawn.vercel.app`
   - **Redirect URLs**, add both: `https://snag-ten-fawn.vercel.app` and `http://localhost:5173`
3. Optional but recommended, so the code box in Snag works when the link opens in the wrong browser: **Authentication → Emails → Magic link** template, add a line containing `{{ .Token }}` (for example `Your code: {{ .Token }}`). The link keeps working without it.
4. Optional: **Authentication → Sign In / Providers → "Allow new users to sign up"**: turn this **off after you have signed in once**, so nobody else can create an account in your project.

## 3. Environment variables

Two public values, from **Project Settings → API Keys** (and **Data API** for the URL):

| Name | Value |
|------|-------|
| `VITE_SUPABASE_URL` | the project URL, `https://<ref>.supabase.co` |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | the **publishable** key, `sb_publishable_...` |

- **Locally:** put them in `.env.local` (already git-ignored), then restart `npm run dev`.
- **On Vercel:** Project → Settings → Environment Variables → add both for Production (and Preview if you want it there).
- **Vite bakes these in at build time.** Adding or changing them on Vercel does nothing until you **redeploy** (Deployments → the latest → ⋯ → Redeploy).
- **Never** put the **secret** key (`sb_secret_...`) or a service role key in any `VITE_` variable, in `.env.local` for this app, in the repo, or in chat. Snag's client does not use it. A test fails the build if it appears in the code or the built bundle.

## 4. First sign-in (what to expect)

1. Open Settings → **Sync across devices**, type your email, **Email me a sign-in link**, open the link on the same device.
2. Snag looks at the cloud (nothing is written yet):
   - **Cloud empty:** it offers **Upload this device's data**. A backup file downloads first; the upload changes nothing on the device.
   - **Cloud has data and this device has only the sample data:** it suggests **Use the cloud's data**.
   - **Cloud has data and this device has your own data:** it shows both summaries and asks. The default is **Keep both**. **Replace the cloud** needs you to type `REPLACE CLOUD`, and downloads backups of both sides first.
3. Do your phone first if it holds the most data (it is the source of truth). Then sign in on the desktop and choose **Keep both** or **Use the cloud**.

## 5. Five-minute verification checklist

- [ ] Table Editor shows 7 tables, each with the RLS badge, and **Authentication → Policies** lists four policies per table (three on `price_observations` and `price_checks`, which are append-only).
- [ ] The app (local or deployed) shows "Saved on this device only · sign in to sync" at the top of each page.
- [ ] You get the email, the link signs you in, Settings says "Signed in as you@...".
- [ ] The setup choice appears, a `.json` backup file downloads, and after you continue the status says **Up to date**.
- [ ] Table Editor → `products`: your items are there, with `user_id` set to your user id (Authentication → Users).
- [ ] Change a target price on the phone, open the desktop, press **Sync now**: the change appears (and vice versa).
- [ ] Turn on airplane mode, edit something: the status says **Offline · saved on this device**, **1 change waiting**; turn it off: it catches up to **Up to date**.
- [ ] **RLS test (second user):** in a private window, sign in with a *different* email. Its Snag must show **no** of your lists in the cloud (the setup panel says "Empty"). In the SQL editor, run `select count(*) from public.lists;` (as the postgres role this shows everything, which is expected). To test as a user: Authentication → Users → copy the second user's id, then run:

  ```sql
  begin;
  set local role authenticated;
  select set_config('request.jwt.claim.sub', '<second user id>', true);
  select count(*) from public.lists;     -- must be 0
  select count(*) from public.products;  -- must be 0
  rollback;
  ```

  Both counts must be 0 while your own rows exist. If either is above 0, **stop syncing and tell me**.
- [ ] Settings → **Export** still downloads a backup, and Import still works.

## If something goes wrong

- **"Sync problem"**: your changes are safe on the device and are retried automatically. Settings → Sync shows the reason and **Retry now**.
- **The email never arrives**: check spam; Supabase's built-in email sender is rate limited (a few per hour). A custom SMTP provider fixes that.
- **Sign-in link opens in another browser** (common on iPhone from the Mail app): use the 6 digit code box in Settings (needs the template line in step 2.3), or copy the link into the browser you use for Snag.
- **Start over linking**: Settings → Sync → "Trouble syncing?" → "Ask me again". It deletes nothing.
- **Local migrations**: the app's own data versions (schema 1 to 6) keep upgrading as before; cloud rows carry `schema_version` (6), and an older Snag refuses rows written by a newer one instead of misreading them.

## What was and was not verified

- **Verified (locally):** the SQL runs on a real Postgres engine (PGlite) with stubbed `auth` and roles, and 50 checks pass for owner-only access, other-user isolation, anon refusal, append-only history, cascade, the app's rules and RLS flags (`supabase/tests/rls-pglite.mjs`). Sync logic, first sign-in flows, offline handling and the UI are covered by unit, component and mocked-backend e2e tests.
- **UNVERIFIED (needs your real project):** applying the migration there, Supabase's real auth (emails, redirects, sessions), PostgREST behaviour (e.g. `upsert ... on conflict` with the composite key, the 1000 row page limit), and RLS against the real `auth.uid()`. Treat the first sign-in as the real test and keep your Export files.
