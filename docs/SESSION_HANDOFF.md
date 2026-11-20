# Session Handoff

_Overwritten each session._

- **Date:** 2026-11-19
- **Branch:** `chore/vercel-config` from `main`, one PR into `main`. Not merged, not deployed.
- **Model/effort:** Sonnet 5.5, low effort, no subagents.
- **Task:** Vercel config only.

## Done

1. Added `vercel.json`: SPA rewrite of all paths to `/index.html`, `buildCommand` `npm run build`, `outputDirectory` `dist`. Vercel serves existing static files and assets before applying rewrites, so they are unaffected. No env vars or secrets.
2. Fixed the stale "set up once the foundation exists" line in the Testing section of `CLAUDE.md`.

## Verified

Typecheck, ESLint, Prettier check, 296 unit tests and production build pass locally (output in `dist`). Not run: e2e (no app change). Rewrite behavior on Vercel itself is unverified.

## Next (owner)

- Review and merge the PR, then connect the repo in Vercel (framework preset Vite) and verify a deployment: deep link such as `/lists` loads, assets load. Only then tick "Vercel deployment connected" in `docs/ROADMAP.md` (left unticked).
