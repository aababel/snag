# Session Handoff

_Overwritten each session. Written 2026-12-03 after the promotion date fix._

## State

Branch `fix/promotion-date-default`, cut from `main` at `31f59cd`. `TaskForm` now leaves the date empty for retailer promotions until the user types one; typed or cleared dates survive a type change; other types still start on the selected day. Not merged. PR #27 (`feat/task-history`) was still open and does not touch `TaskForm.tsx` or `promotion.test.tsx`; expect a conflict only if it also edits these docs.

## Verified

Typecheck, lint, format check, build, 1048 unit tests, 158 e2e runs (`CI=1`, Playwright Chromium, because Edge is not installed here). Promotion form viewed once at phone width, light theme. Not checked: dark theme, desktop by eye, real iPhone Safari.

## Carried over from 2026-11-23 (not rechecked this session): owner to do before sign-in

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
