# Session Handoff

_Overwritten each session._

- **Date:** 2026-11-19
- **Branch:** `docs/deployment-verified` from `main`, one PR into `main`. Not merged.
- **Model/effort:** Sonnet 5.5, low effort, no subagents.
- **Task:** record the verified Vercel deployment. Docs only.

## Done

- Ticked "Vercel deployment connected" in `docs/ROADMAP.md` (owner verified the deployment by hand).
- Added the live URL (https://snag-ten-fawn.vercel.app/) and deployment status to `README.md` and `docs/PROJECT_STATUS.md`.
- Recorded that the owner verified real iPhone Safari by hand (safe-area spacing, export download, refresh on a non-home page); automated tests cover desktop only. Updated the stale "Safari not tested" lines in README, PROJECT_STATUS and the ROADMAP accessibility item's note (that item stays unticked).

## Verified

`npm run format:check` only (docs change). The deployment itself was verified by the owner, not by me; I did not open the URL.

## Next (owner)

- Review and merge. M6: owner review of provisional decisions, then tag the MVP.
- `docs/DECISIONS.md` ADR line about WebKit not being tested was left as written history.
