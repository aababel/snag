# Session Handoff

_Overwritten each session._

- **Date:** 2026-11-20
- **Branch:** `feat/mvp-build`, draft PR #4 into `main`. Not merged, not deployed, no tag.
- **Model/effort:** Sonnet 5.5, medium effort, no subagents.
- **Task:** fix the findings of an independent read-only review (items A1 to C9). Details and rationale: `docs/DECISIONS.md` (entries dated 2026-11-20) and `CHANGELOG.md`.

## Status of each item

Fixed, each with a regression test: A1 load-error reset, A2 multi-tab, A3 purchased delete/undo warning, A4 import rules and https images, B5 budget disclosure, B6 stale-price note, stock note and $0 price, C7 `useToday`, C8 backup download, C9 preview date, single-commit settings, basis wording on Home, promotion rule.

Partly different from the request:

- **A4 "task completedAt before the task date"** was implemented as "before the task's `createdAt`" (plus done/`completedAt` must agree), because finishing a task before its due date is legitimate. Owner to confirm.
- **A4 "discounts that make no sense"**: the schema already rejected a discount larger than the item; that is the rule, and it covers a discount on a $0 item. No new rule invented.
- **A4 import-only**: the new rules are in the importer, not the storage schema, so they can never make saved data unreadable.
- **A2** shrinks the lost-update window to a few microtasks; it cannot close it (no compare-and-swap in localStorage). No Web Locks.
- **B6/A4**: a test for `createObservation` rejecting $0 was added together with its fix, not before it. The hook test `useToday` was also written alongside the code; I checked it fails when the timer interval is broken.

## Numbers

- Unit and component tests: 295 pass (was 247). Domain coverage 99.24% statements, 96.93% branches.
- Local e2e (Edge): 52 passed after the fixes. CI `check` and `e2e` green on `6c37484`.
- Typecheck, ESLint, Prettier check and production build all pass.

## Noticed, not changed

- Deleting a whole list that contains a purchased item still deletes the purchase records (A3 asked only about products).
- `setBudget` and `setConsiderMargin` mutations are unused now (only their tests use them).
- `CLAUDE.md` Git section still says "No remote exists yet"; `origin` exists.
- A product `url` (retailer link) may still be `http://`; only image links were required to be https.
- A product can have an observed price of $0 saved from before this change; stored data is deliberately not rejected, but such a backup will not re-import.
- Unverified: real mobile Safari (download, file picker, focus/visibility refresh), real two-device or two-window behaviour in a browser (tested with two providers on one in-memory adapter plus dispatched events).

## First things to review

1. `docs/DECISIONS.md` entries dated 2026-11-20, especially the 7-day recheck threshold, the promotion "confirmed" rule, and the `createdAt` interpretation.
2. Try two windows on the same browser profile by hand.
3. The new Home wording (each total states its basis).

## Gotchas

- File names that differ only by case break the TypeScript build on Windows (`formParsing.ts`, `backup.ts` naming).
- Seed data is written on first run only; clear `snag:data` to see it again. A reset from the load-error screen keeps the old value in `snag:data.backup`.
- `src/features/.gitkeep` is still present.
