# Session Handoff

_Overwritten each session. Written 2026-11-20 at the end of the Day 2 QA session._

## State

- `main` holds the MVP, `v0.1.0` (tag on 37c677a), target suggestions (PR #9) and the Day 2 cleanup (PR #8). CI on `main` was green for the PR #9 merge. The live site (https://snag-ten-fawn.vercel.app/) served the same JS bundle as a local build of `main` at that point; Vercel's own deployment status was not readable from here.
- The QA and hardening work is **not merged**: merges were denied by the owner's settings. It is a stack of eight pull requests, each based on the one below it. Merge bottom first (CI was green on #10 to #16; check #17 and #18 before merging):

| Order | PR | Branch | Task |
|---|---|---|---|
| 1 | #10 | `test/visual-qa-matrix` | Visual QA matrix; purchases tap target, empty history on purchased items, retailer link wrap; layout e2e |
| 2 | #11 | `test/a11y-keyboard` | Keyboard focus fixes; keyboard and axe e2e |
| 3 | #12 | `test/data-safety` | Backup round-trip, malformed input and storage-failure tests |
| 4 | #13 | `test/money-dates` | Money edge cases; Los Angeles DST tests; test zone pinned |
| 5 | #14 | `test/quality-pass` | Recommendation and budget behavior tests |
| 6 | #15 | `fix/calendar-requirements` | Tasks due today stay visible; calendar backlog |
| 7 | #16 | `test/robustness-perf` | Long-text overflow fixes; performance report |
| 8 | #17 | `docs/clean-clone-verification` | Clean clone, secret scan, docs aligned with code |
| 9 | #18 | `docs/final-handoff` | This handoff |

After merging, tag `v0.1.1` (adds target suggestions and the QA and hardening work) once CI on `main` is green.

## What this session did

Everything is recorded with results and what was not checked in `docs/QA_LOG.md`. Bugs fixed (each with a regression test written first): purchases link tap target; purchased items showing an empty chart and a prompt to add a price; keyboard focus lost on six control swaps; tasks due today vanishing when another day was selected; long unbroken text overflowing Home, the item and edit pages, list pages and Purchases. Tests added: about 150 (backup round trips and malformed files, storage failures, money parsing, daylight-saving dates, recommendation and budget cases, keyboard, axe, layout, calendar).

## Not verified

- Real iPhone Safari, VoiceOver, NVDA or any screen reader, forced-colors mode.
- Vercel's deployment status (`gh api` was denied and the Vercel CLI is not installed).
- Calendar day cells are 40px wide at 320px (accepted, in the backlog).
- Clean-clone e2e (CI does that); other time zones; memory use; more than about 200 items.

## Decisions waiting for the owner

CONSIDER at target + 15%; the 7-day stale note as a note only; the 20% suggestion default; the seed targets, which are unreviewed placeholders; the Christmas 2026 budget (unset).

## Owner to do

Merge the stack in order; confirm the Vercel deployment; edit the two Revice reference prices in the app ($88.00 and $38.00); enter the six observed prices from `docs/PRICE_NOTES.md`; set your own targets and budget; open the live site on your iPhone and check the retailer links and suggestions.

## Backlog

See `docs/ROADMAP.md`: reschedule a task, past activity, the selected day following midnight, 44px calendar cells at 320px.
