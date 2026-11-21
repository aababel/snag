# Session Handoff

_Overwritten each session. Written 2026-11-20 at the end of the polish round._

## State

`main` has the MVP, `v0.1.0`, `v0.1.1`, target suggestions, the price-paid purchase model (schema 4) and the Spent/Saved summary (PR #20). This session's work is on `feat/day2-polish`, one PR into `main`, in this order (the image work is last so it can be reverted alone):

1. **Automatic budget.** With no budget set, the budget is the full reference price of every non-skipped item, derived on each call and never stored (`budgetIsAutomatic`, `automaticBudgetUnpricedCount`). Labelled "Budget (automatic)" with a helper line and a link to Settings (`#budget`, field focused); gone once a budget is set. The budget is global, as before.
2. **Purchases tab only.** Home lost Spent, Saved, to go, the budget and return alerts. Purchases now has Returns closing soon (14 days), Where you stand, then the records.
3. **Home and Calendar merged.** Home: Today, Needs your attention, the agenda, then the calendar (agenda before calendar on a phone; calendar in a right column from 1024px). No Calendar tab; `/calendar` redirects to `/` with its query; `?date=YYYY-MM-DD` selects a day. Calendar cells are at least 44px wide at 320px. Removed as obsolete: `CalendarPage.tsx`, `DashboardPage.tsx`.
4. **Per-list Spent and Saved** on each list page (`budgetForList`, same math as the app-wide figures).
5. **Purchased cards** on a list: dashed, quieter, Purchased label and icon, "Paid $68.00", the saving line, the date; no target or recommendation.
6. **Automatic images:** `api/link-preview.ts` (+ `api/_lib/linkPreview.ts`), client queue and hooks, "Find image" button, `vercel.json` no longer rewrites `/api/...`. Docs and an ADR cover the SSRF mitigations and the abuse risk that remains.

## Assumptions

- The budget stays one global figure (it never was per list).
- There is no "archived list" in the data model, so nothing special was computed for it; lists whose items are all bought or skipped are tested.
- List pages keep their own "to go" line; only Home was cleared of purchase information.
- The old Calendar had no query parameter, so Home gained `?date=` to make the redirect meaningful.
- The app stores https images only, so the client treats an `http` image from a store as "not found".

## Not verified

- **No real retailer was ever contacted.** The endpoint's logic is tested with injected DNS and fetch; the client with mocked `fetch`; the browser flow with intercepted routes. Whether real stores answer it (or block Vercel) is untested.
- The deployed function: see the PR for what the Vercel preview check returned.
- The Playwright MCP could not be used (it only allows `http://localhost:5173`, held by a stale dev server here). Visual checks were Playwright scripts plus screenshots viewed by eye: Home at 320 light and 1280 dark, the Purchases tab at 390 light, the list page at 390 light. Measured without being viewed: overflow, 44px targets and nav clearance at 320, 390, 768 and 1280 (the layout e2e), and the other light/dark pairs.
- Real iPhone Safari, VoiceOver or NVDA, Vercel's dashboard status.
- E2E ran locally on a temporary port with a temporary config (not committed); CI is the other place it runs.

## Owner to do

Merge the PR (`gh pr merge <n> --merge`); check the Vercel deployment; try real retailer links for images on the live site; set your own budget if you want a limit (the automatic one is just the full price of the list); look at everything on your iPhone.

## Backlog

See `docs/ROADMAP.md`: image upload as a fallback, protecting the endpoint from abuse, edit a recorded purchase, and the calendar items.
