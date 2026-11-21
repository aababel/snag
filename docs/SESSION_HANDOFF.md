# Session Handoff

_Overwritten each session. Written 2026-11-20 at the end of the purchase-form follow-up._

## State

- `main` (CI green at the start of this session) has the MVP, target suggestions and the Day 2 QA stack; tags `v0.1.0` and `v0.1.1` exist and were not touched.
- This session's work is on `feat/purchase-price-paid-and-summary`, one PR into `main`, two commits:
  1. **Price paid, not item price and discount (schema 4).** The form asks for "Price you paid" (after any discount; required; empty at first; the reference price is helper text) and shows the saving live and politely announced. No discount field. A purchase stores `paidCents`; total paid = price paid + tax + shipping. Migration 3 to 4 sets `paidCents = itemCents - discountCents` so every total is unchanged; a discount larger than the price (possible only in a hand-edited file) becomes $0 paid plus a note on the record. Backups of schema 1 to 3 import and migrate; exports write schema 4. The saving is `signedSavingsCents` in `pricing.ts`.
  2. **Where you stand.** Home and Purchases share one component: Spent and Saved up front (Saved is item prices only; a net overspend reads "Over reference"; uncounted items are noted), then "Remaining items at full price, minus planned savings, equals to go" as a labelled table, with notes for items with no target (counted at full price) and no reference price (left out). "To go" was redefined so the three numbers add up; the budget "after plan" estimate and the list pages use the same figure. See `docs/DECISIONS.md`.

## Known limits

- The saving uses the product's **current** reference price, so editing a reference price changes the savings shown for past purchases (recorded in DECISIONS; no snapshot stored).
- There is no edit-purchase screen (only record and undo), so "apply the same to editing" had nothing to change. It is in the ROADMAP backlog.
- The unit-test zone is America/Los_Angeles.

## Not verified

- Real iPhone Safari, VoiceOver or NVDA, forced-colors mode.
- Vercel's deployment status (not readable from here), and the live site after this PR deploys.
- The Playwright MCP could not be used: it only allows `http://localhost:5173`, which is held by a stale dev server here. Visual checks were done with Playwright scripts and screenshots instead (Home 320 light, 320 and 1280 dark with an over-reference item, an uncounted item and very large numbers; the empty state at 390 dark; Purchases at 390 dark and light; the form with and without a reference price at 390). Not viewed by eye: Purchases at 320, and several light/dark combinations of the table (covered by a no-overflow check at every width but not by eye).
- E2E ran locally against a dev server on port 5191 with a temporary config (not committed); CI is the other place it runs.

## Owner to do

Merge the PR (`gh pr merge <n> --merge`); check the Vercel deployment and the live site; tag a new version if you want one; enter your real purchases in the new form (your saved data is migrated on load and written with your next change); set targets and the budget; confirm the provisional rules in `docs/DECISIONS.md`.

## Backlog

See `docs/ROADMAP.md`: edit a recorded purchase, and the calendar items.
