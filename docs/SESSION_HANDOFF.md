# Session Handoff

_Overwritten each session. Written 2026-11-23 after the autonomous Supabase sync session._

## State

Branch `feat/supabase-sync`, cut from `main` (PR #23 was already merged). One PR, not merged. Optional cloud sync is built and tested against fakes; **nothing has been applied to or run against your real Supabase project.** With no `VITE_SUPABASE_*` settings the app is exactly the local-only app it was.

## Owner to do (before you can sign in)

Follow `docs/SUPABASE_SETUP.md`; in short:

1. **Export a backup from the phone and the desktop first** (Settings → Export).
2. Supabase SQL editor: run `supabase/migrations/20261123000000_init_snag_schema.sql`.
3. Enable the Email provider; set Site URL `https://snag-ten-fawn.vercel.app` and Redirect URLs for it and `http://localhost:5173`.
4. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` on Vercel (publishable key only), then **redeploy** (Vite bakes them in at build time).
5. Sign in on the phone first; read the choice screen; run the 5 minute checklist, including the second-user RLS test.

## Risks to your data

- Sync only writes where you choose, after a backup file download. The riskiest choice, "Replace the cloud", needs a typed phrase and downloads both sides first. "Keep both" is the default when your device has your own data.
- Local data is only ever changed through the normal serialized commit; a failed upload or pull leaves it untouched (tested).
- Unknowns (UNVERIFIED): real auth emails and redirects, PostgREST upsert behaviour on the composite key, the real `auth.uid()`. Treat the first sign-in as a test and keep your Export files.
- Per-record last write wins, no per-field merge, deletions inferred without tombstones (guards in DECISIONS). Two devices editing the same item within seconds can pick the wrong winner; the loser is kept in the conflict list.
- Two things on the phone I did not touch: its data, and the hoodie purchase's missing price paid.

## Not verified

- Everything that needs the real project (above). The SQL and RLS were verified on a local Postgres engine (PGlite, stubbed `auth` and roles; `supabase/tests/rls-pglite.mjs`, 50 checks), not on Supabase.
- Real iPhone Safari (including the sign-in link opening in another browser), VoiceOver. No Docker or Supabase CLI here.

## Backlog

Scheduled checks (PROPOSED ADR only), alerts, edit a recorded purchase (needed to fill in the hoodie's price paid), tombstones for deletions if the guards ever get in the way.
