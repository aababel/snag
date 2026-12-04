# Changelog

All notable changes to Snag. Dates are absolute. The format follows [Keep a Changelog](https://keepachangelog.com/); there is no released version yet.

## [Unreleased]

### Fixed

- 2026-12-03: the Add a task form no longer pre-fills a date for a retailer promotion; a date you type yourself is kept when you change the type, and your own tasks still start on the selected day.
- 2026-12-02: first upload on iPhone Safari failed with "Load failed" because the backup file download that precedes it cancelled the upload request (a preflight was answered, then no request was sent). The upload now waits briefly after the download and retries once if the browser cancels it (uploads are safe to repeat). A blocked request is no longer reported as "You appear to be offline"; the message now shows what the browser reported, and "offline" is shown only when the browser is offline.

### Added

- 2026-11-23: optional cross-device sync with Supabase. Email-link sign-in; a local-first sync engine (per-record last write wins, price history merged by id, offline edits kept and retried); a first sign-in choice that backs up first and never merges silently (upload, use the cloud, keep both, or replace with a typed confirmation); a sync status line; an owner-only RLS migration in `supabase/migrations/`. Works fully without any Supabase settings. Setup: `docs/SUPABASE_SETUP.md`. Not yet verified against a real project.
- 2026-11-23: **Check price** (item page) and **Check all** (list page). A Vercel function, `/api/check-price`, reads one public product page (schema.org JSON-LD, then OpenGraph tags), obeys robots.txt, uses an honest User-Agent, blocks private addresses and never works around a 403, 429 or captcha. The result is recorded as a new price observation labelled "Auto-checked, variant not confirmed" (or "matched your linked variant" only when the page data proves it); failures are logged, shown in plain words with a one-tap "Enter the price yourself", and the last good price stays as the verdict, marked stale. Schema 6 adds price provenance and the check log, with a migration.
- 2026-11-23: a purchase's price paid may be unknown (schema 5); the seed's Aritzia hoodie is now the Cozy Sweatfleece MEGA Fit, already bought, price paid not recorded. Spent and Saved leave it out and say so.
- 2026-11-20: automatic product images. An item with a link and no image gets its picture from the store page's Open Graph image through `/api/link-preview` (Snag's first server-side piece, with SSRF protections), when the link is added or changed and once per item per session when shown, two at a time; a "Find image" button on the item form; images show with a fixed aspect ratio, lazy loading, the item name as alt text and a letter-tile fallback. `vercel.json` no longer rewrites `/api/...` to the app.
- 2026-11-20: automatic budget (the full reference price of everything on your list) when no budget is set, labelled and replaced by your own; Returns closing soon on Purchases; Spent and Saved on each list's page; purchased cards on a list show what you paid and what it saved; Home shows the calendar and agenda (`?date=YYYY-MM-DD` selects a day).
- 2026-11-20: Home and Purchases share a "Where you stand" block: Spent (including tax and shipping) and Saved (reference minus price paid, item prices only, or "Over reference"), then a table that adds up (remaining items at full price, minus planned savings, equals to go) with notes for items with no target (counted at full price) and no reference price (left out), and an empty state. The budget "after plan" estimate and the list pages use the same to-go figure.
- 2026-11-20: the purchase form takes the **price you paid** (after any discount; required; never pre-filled) and shows the saving live against the reference price, announced politely to screen readers. Focus moves into the form when it opens, back to the button on cancel, and to "Your purchase" after saving. A purchase's page shows the saving too.
- 2026-11-20: Suggested target on the item form and item page (reference price minus a percentage, with the reason; lowest seen price shown as information from 3 observations; "Use this" applies it, never automatically). New setting for the percentage (default 20, 1 to 90) and schema version 3 with a migration that adds it.
- 2026-11-19: "View at <retailer>" link on item cards and the item page (http/https only, opens in a new tab), "Add link" when an item has none, seed links for six Christmas 2026 items, and a schema 1 to 2 migration that fills empty links on saved seed items.

- 2026-11-19: Design brief and verified tokens (`docs/DESIGN.md`); app shell with routing, responsive navigation, self-hosted fonts, and a persisted light/dark theme.
- 2026-11-19: Domain core: integer-cent money helpers, stable ids, zod schemas with integrity checks, append-only price observations, recommendation engine with reasons, centralized budget and savings math, product state transitions, purchase records, and the Christmas 2026 seed.
- 2026-11-19: Lists and items (create, edit, skip, delete), item cards with image fallback, manual price entry with observation dates, availability, and an accessible SVG price history chart.
- 2026-11-19: Home dashboard, shopping calendar with a task checklist (your own checks kept separate from confirmed promotions), purchase recording with discount, tax, shipping, and return deadline, and an optional budget.
- 2026-11-19: JSON backup export and validated, confirmed import.
- 2026-11-19: Playwright smoke, accessibility (axe), and critical-flow tests; CI end-to-end job.

### Fixed

- 2026-11-20 (QA pass): a task due today no longer disappears when you select another day on the Calendar; keyboard focus is no longer lost to the page when "Suggest a target", "Use this", "Dismiss", the two-step delete/undo confirmations, "Add a task" and the import "Cancel" swap controls; long unbroken names no longer make Home, the item page, the edit page, list pages or Purchases scroll sideways; the Purchases item link is a 44px tap target; a purchased item with no history no longer shows an empty chart and a prompt to add a price.
- 2026-11-20: seed reference prices for Revice TLC Jeans ($88.00) and Revice Westside Tank ($38.00) corrected from the sale prices; fresh installs only, saved data is not changed. Seed total fixtures updated.
- 2026-11-20 (review fixes): the load-error screen no longer offers to replace data saved by a newer version, and keeps a copy (`snag:data.backup`) before any reset; two tabs no longer overwrite each other (changes apply to freshly read data, and tabs reload on storage, focus and visibility changes); purchased items cannot be deleted and undoing a purchase says what is discarded; import rejects future dates, $0 prices, inconsistent tasks and non-https images; the budget "after plan" figure says how many items it leaves out; prices over 7 days old carry a recheck note; "today" updates past midnight; backup download works in Safari and Firefox; the import preview shows the local date; budget and margin save together; each Home total states its basis; a promotion is "confirmed" only with a link or a real source note.
- 2026-11-20: a list that contains purchased items can no longer be deleted (undo the purchases first); removed the unused `setBudget` and `setConsiderMargin` mutations.

### Changed

- 2026-11-20: Home no longer shows spent, saved, to go, the budget or return deadlines (they are on Purchases). The Calendar tab is gone; `/calendar` redirects to Home. Calendar cells are at least 44px wide at 320px.
- 2026-11-20 (schema 4): the purchase discount field is gone. A purchase stores the price paid; total paid = price paid + tax + shipping. Saved data and backups from schema 1 to 3 are migrated with every total unchanged (a discount larger than the price, possible only in a hand-edited file, becomes $0 paid with a note). Fixes a double-count: the old form subtracted a discount from a price that was already discounted.
- 2026-11-20: the unit-test zone is pinned to America/Los_Angeles; added tests for backup round trips across schema versions 1 to 3, malformed backups, storage failures, money parsing, daylight-saving dates, recommendation and budget cases, keyboard and axe flows, and layout (`docs/QA_LOG.md`).
- 2026-11-20: `v0.1.0` tagged on the merge of PR #8.
- 2026-11-20: removed committed scratch screenshots; `scratch-*.png` is now gitignored. Added `docs/PRICE_NOTES.md` (owner-entered prices and placeholder-target verdicts).

### Known limitations

- Real mobile Safari and real device safe-area insets are untested.
- Data lives in one browser; there is no sync.
- Recommendation thresholds, budget handling, and the data model are provisional pending owner review (see `docs/DECISIONS.md`).
