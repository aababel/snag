# QA Log

Dated, honest record of what was checked and the result. Newest first.

## 2026-11-20 — Polish round (automatic budget, Home merge, per-list figures, purchased cards, image finder)

- **Layout (automated, Edge):** `e2e/layout.spec.ts` now checks Home at 320, 390, 768 and 1280: no horizontal overflow, every button, link and field at least 44px (links inside a sentence exempt), and nothing under the tab bar when scrolled to the bottom. It caught nothing at the end because calendar cells were made edge to edge on a phone to reach 44px at 320.
- **By eye (Playwright screenshots):** Home at 320 light and 1280 dark, with tasks, a buy-now item and a calendar; Purchases at 390 light with the automatic budget, Returns closing soon, an over-reference item, an item with no reference and long names; the list page at 390 light with Spent and Saved and purchased cards. **Not viewed by eye:** 768; the list page dark; Purchases dark and at 1280; the item form's Find image message beyond a DOM check.
- **Accessibility:** axe on every route including the item form (Find image) and Home with tasks; keyboard e2e unchanged and passing. Find image keeps focus on its button and reports through a polite status region.
- **Image finder safety tests:** 106 tests with injected DNS and fetch: URL validation (schemes, credentials, ports, IP literals in every spelling, local names, allowed hosts), 33 address cases (loopback, private, link-local, metadata, CGNAT, multicast, IPv4-mapped, NAT64, 6to4, Teredo, documentation), redirects to private hosts and non-https, the 3-redirect limit, blocks (401, 403, 429, 503) not retried, captcha, non-HTML, timeouts, and the pinned lookup. **No request to any real site was made.**
- **Not checked:** the function on a real deployment against a real store; DNS behaviour on Vercel's network; behaviour under load or abuse.

## 2026-11-20 — Task 8: clean clone and docs verification

**Clean clone.** A fresh `git clone` of the repository (checked out at the tip of the QA stack, `test/robustness-perf`) in a temporary folder, Node v26.13.1: `npm ci` (263 packages, 0 vulnerabilities reported), `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm test` (479 passed), `npm run test:coverage` (all files 99.32% / 98.29%, thresholds met), `npm run build`, and `npm run dev` (served HTTP 200). All worked as the README says. Two deviations, both stated: the dev server ran on port 5180 because 5173 was already in use on this machine, and Playwright e2e was **not** run in the clone (its config reuses an already-running server on 5173, which would have tested the main working tree, not the clone); a clean-checkout e2e run is what CI does and it is green on `main`.

**README fixes:** status said "not yet tagged" (now `v0.1.0`); setup now uses `npm ci`; added the suggested-target bullet; the "desktop only" note now says desktop and mobile-sized Chromium/Edge profiles.

**Secrets.** Scanned the tracked files and every commit on every ref for common token and key shapes (GitHub, OpenAI/Anthropic-style, AWS, Slack, Google, private-key headers, JWTs, and `password/secret/token/api_key = "..."` assignments). No matches in any file or commit. Tracked env-like files: `.env.example` only (comments, no values). `.gitignore` covers `.env`, `.env.*` (except the example), `.claude/settings.local.json`, `node_modules`, `dist`, `coverage`, `test-results`, `playwright-report`, `.playwright-mcp`, logs, OS files and `scratch-*.png`. **Found, not changed:** 32 older commits were authored with a school email address (`1036264@lwsd.org`) instead of the GitHub no-reply address; history is not rewritten (rule), so they remain visible in the log.

**`npm audit`:** 0 vulnerabilities, nothing to fix. `npm outdated` lists only newer majors or a minor: `typescript` 6.0.3 to 7.0.2, `jsdom` 29.1.1 to 31.0.1, `@types/node` 22 to 26, `lucide-react` 1.76.0 to 1.77.0. Not upgraded (majors are out of scope; the pins are explained in DECISIONS.md; the lucide minor was left alone as it is not a vulnerability fix).

**Docs checked against the code and corrected:** ARCHITECTURE (was labelled for `feat/mvp-build`, said Vercel was not set up and that two tabs were unhandled; now describes the storage-event reload and its remaining race, the pinned test zone and the focus rule), CLAUDE.md (phase line and layout), DESIGN (interaction notes added; token tables match `index.css`), PRODUCT_REQUIREMENTS (matches; suggestion paragraph present), ROADMAP, CHANGELOG, PROJECT_STATUS (test counts). "Docs complete" ticked on that basis.

**Not checked:** the dev server on port 5173 in the clone; a clone on another OS; docs wording beyond factual claims.

## 2026-11-20 — Task 7: performance and robustness

**Bundle (production build, `npm run build`):** one JS file of 439.7 kB (133.5 kB gzip), CSS 22.6 kB (5.8 kB gzip), self-hosted font files 11 to 58 kB each (five woff2 files, about 148 kB together, loaded as needed). By source size inside the JS bundle: react-dom about 620 kB, zod about 362 kB, react-router about 360 kB, app code about 194 kB, lucide-react 23 kB (icons are imported one by one). **Decision: no lazy loading.** The price chart is a small piece of the app code, and the three big pieces (React, zod validation of saved data on every start, the router) are needed on the first screen, so splitting would add requests without a clear win.

**Stress data** (Edge, dev server, 390 and 1280 wide; 200 extra items with 3 very long names, a 134-character unbroken name, 100 images that cannot load, 100 observations on one item, long links, retailers and notes):

| Page | Time to settled (ms) | Result |
|---|---|---|
| List of 207 items | about 810 | 4,850 DOM nodes, no overflow, failed images fall back to the monogram tile |
| Home with 207 items | about 650 to 700 | Overflowed by up to 1,066px: **fixed** |
| Item with 100 observations | about 620 to 650 | Chart and table fine |
| Item with a very long name; edit form; purchases; calendar | about 650 to 690 | Fine (purchases and others had overflow with unbroken text: **fixed**, see below) |
| Saving a price with 207 items | 55 to 56 | Fast |

These are one-off timings on this machine including page navigation and the dev server, so they show "nothing is slow", not a benchmark. No virtualization was added: 207 items render in well under a second.

**Bugs found and fixed (layout with long unbroken text; each was a grid or flex item that would not shrink):** Home "Needs your attention" list and task list (grid items), the task's product link, the item page's observation table "Where" column, the back link, the page header, the Purchases card title, and the lists and list-detail grids. Regression: `e2e/layout.spec.ts` "a very long, unbroken product name does not break any page layout" fails on Home, the item page, the edit page, list detail and Purchases before the fixes and passes after.

**Not checked:** memory use, a throttled CPU or network, an iPhone, more than about 200 items.

## 2026-11-20 — Task 6: calendar and tasks against the requirements

Requirement: "Interactive shopping calendar and daily task checklist" (MVP feature 5), plus the calendar rules in DECISIONS.md. Checked in the real app with Playwright (`e2e/calendar.spec.ts`) and in component tests.

| Requirement | Result |
|---|---|
| Daily tasks (a list for the selected day) | Works |
| Upcoming events ("Coming up") | Works |
| Check-off | Works (checkbox, moves to Done) |
| Custom reminders | Works (type "Reminder") |
| Reschedule | **Not available**: a task's date can only be set when it is created. Larger gap, in the ROADMAP backlog |
| Past activity | Partly: completed tasks are listed under "Done", but without a completion date and not ordered by it. In the ROADMAP backlog |
| Own checks versus confirmed promotions | Works (labels, icons, source note shown; weak notes count as your own) |
| Product links from tasks | Works (task links to its item) |
| No pre-filled sale dates | Confirmed: seed has no tasks; no Black Friday or Cyber Monday anywhere in the app |

**Bug found and fixed:** tasks due today disappeared from the page when you selected any other day (the "today" group was computed but never shown, and the selected-day list shows only that day). Now an open task due today appears under "Due today" while another day is selected. Regression: `src/features/calendar/calendarToday.test.tsx` (failed before the fix: the task was not found), plus the e2e above.

**Found, not fixed (backlog):** the selected day does not follow midnight if the page stays open (it keeps the day that was selected at load); reschedule; completion date for past activity; the 40px-wide day cells at 320px.

**Not checked:** a real iPhone; very large numbers of tasks.

## 2026-11-20 — Task 5: test quality pass

**Result: no vacuous or implementation-coupled tests found; behavior gaps filled.**
- Searched all tests for skipped/focused tests, `expect(true)`, and conditional assertions that could pass without asserting. None are skipped. Every `if (r.ok)` / `if (!r.ok)` is preceded by an explicit `expect(r.ok)` assertion, so none can pass vacuously. The one `if (result.ok)` in the `__proto__` import test accepts either outcome on purpose (the assertion is on pollution).
- Mutation spot-check (each change made by hand, suite run, change reverted): `<=` to `<` at the BUY_NOW threshold (4 tests failed), `<=` to `<` at the CONSIDER ceiling (4 failed), `Math.round` to `Math.floor` in `percentOfCents` (4 failed), dropping purchased items from the target total (2 failed), flooring the suggestion discount (1 failed). All five were caught.
- Added recommendation cases: CONSIDER ceiling rounding to a whole cent ($10.01, 10 cents), 0% margin has no CONSIDER band, target above reference follows the target (documented), out-of-stock with no price or no target is UNKNOWN, other products' observations ignored, WAIT reason cites the ceiling. Added budget cases: a purchase is counted once (spent, not remaining), the net price paid replaces the target in the target total, undoing a purchase puts the item back, no budget leaves budget figures null while spending stays, purchased item with no reference, empty plan with a $0 budget.
- Strengthened one weak assertion (`toBeTruthy` on a found element, now `toBeInTheDocument`).

**Coverage per domain file (statements / branches, from `vitest --coverage`):** budget 100 / 100, dates 97.36 / 88.88, ids 100 / 100, migrations 100 / 100, money 100 / 96.87, pricing 100 / 100, productState 100 / 100, recommendation 100 / 100, schema 98.64 / 100, seed 100 / 100; all domain files 99.32 / 98.29. Everything is above the 80% target.

**Not checked:** UI component tests were skimmed, not audited line by line; no full mutation-testing tool was run.

## 2026-11-20 — Task 4: money and date correctness

**Result: no defects found; tests added.** The domain code was read in full (`money.ts`, `dates.ts`, the stale-note and return-deadline logic, `useToday`). Money is parsed from digit strings and bounded by `isCents`; dates are whole `YYYY-MM-DD` strings compared by UTC day numbers, so daylight saving cannot add or drop a day.

**Added:** `parseMoney` edge cases (accepts `$1,234.5`, `$ 5`, `0001`, the $99,999,999.99 maximum; rejects `.99`, `12.345`, `1e3`, `-0`, `+5`, `(5)`, full-width and Devanagari digits, `Infinity`, `NaN`, `0x10`, embedded newline, and 400-digit strings, none of which throw); Los Angeles date tests (`src/domain/datesLosAngeles.test.ts`: local-vs-UTC day late in the evening, `addDays`, `daysBetween` and the month grid across Mar 8 and Nov 1, 2026); `useToday` rollover at local midnight on both change nights and on the 25-hour day; the 7-day stale note across the November change and for a price dated after today. The test zone is now pinned to America/Los_Angeles in `vite.config.ts` (`test.env.TZ`), so the whole suite runs the same on a laptop and in CI; the full suite passes under it.

**Behavior worth knowing, not changed:** `.99` and `12.` are rejected on purpose (existing tests say so) with the message "Enter an amount like 145 or 145.50, with at most two decimals." A leading `.` is a plausible thing to type; accepting it would be a behavior change, so it is listed here instead.

**Return deadlines and overdue tasks:** existing tests cover the 14-day window edges, tasks due today versus overdue, and completed tasks never being overdue. There is no way to reschedule a task (no mutation); see task 6.

**Not checked:** other time zones (the zone is fixed to Los Angeles); a real device clock change.

## 2026-11-20 — Task 3: data safety

**Result: no defects found; tests added.** Existing tests already covered: corrupt JSON and wrong-shape data at load (value kept, backup before any reset, reset blocked when the backup fails), newer schema version (never offered a reset), quota errors on write (screen keeps the previous state), private-mode `localStorage` access errors in the adapter, and the confirm-before-replace import flow (cancel leaves data alone).

**Added** (`src/features/settings/backupHardening.test.ts`, `src/data/storageStates.test.tsx`; 42 tests):
- Export then import round-trips of a fuller dataset and of the plain seed written as schema 1, 2 and 3, a user-entered link surviving the 1 to 2 step, and a purchase with every money field.
- 16 malformed-data cases (wrong type, missing field, string/negative/fractional/huge/beyond-safe-integer cents, 5,000-character name, 100,000-character note, duplicate ids, broken references, setting out of range, `javascript:` link) and 12 malformed-file cases (empty, array, null, number, wrong app, no data, string or fractional version, truncated JSON), the future version 99 and an over-size file. Each is rejected with a reason and does not throw.
- At load: storage unavailable shows an alert, offers no reset and performs no write; corrupt data of three kinds shows an alert and performs no write, and the stored value is byte-identical.

**Not checked:** a real browser in private mode (the unavailable case is simulated with an adapter that fails every call), a real full-quota localStorage, two tabs writing at the same moment (documented limitation).

## 2026-11-20 — Task 2: accessibility and keyboard

**Checked (automated, Edge, desktop and mobile profiles):** axe (WCAG 2.0/2.1 A and AA) on every route, light and dark, as before, plus the new suggestion UI (shown on a new item; asked for on an existing one) and an invalid form. Keyboard flows with real key presses: add an item, use a suggestion, enter a price (Enter submits), mark purchased and record a purchase, export a backup (Space), import then cancel the confirmation. Reduced motion: the stylesheet's `prefers-reduced-motion` rule was confirmed to zero transitions on the nav. Error association: an invalid field has `aria-invalid`, `aria-describedby` pointing at visible words. Status chips are icon plus label (read in `StatusChip.tsx`), not color alone.

**Bugs found and fixed (all were keyboard focus lost to the page when the focused button was replaced; WCAG 2.4.3):**
1. "Suggest a target", "Use this" and "Dismiss": focus fell to the page. Now focus moves to "Use this" after Suggest, back to "Suggest a target" after Dismiss or Use this, and a polite live region says "Target set to $X."
2. Two-step confirmations (delete item, undo purchase, delete list): focus now moves to the safe "Keep it" and back to the trigger.
3. "Add a task": focus now enters the first field and returns to the button on close.
4. Import confirmation: Cancel now returns focus to the file picker.
Regression: `e2e/keyboard.spec.ts` (four tests failed before the fixes, with focus on the page body).

**Not checked:** a real screen reader (VoiceOver/NVDA), real iPhone keyboard or Switch Control, forced-colors mode, text zoom to 200% by eye. axe only finds part of the issues; the focus order was reasoned from the DOM order and the keyboard flows, not audited with a screen reader.

## 2026-11-20 — Task 1: visual QA matrix

**Method.** An automated audit script drove Edge through Playwright (dev server, fresh seed) at widths 320, 390, 430, 768 and 1280 in light and dark, on 14 pages/states (140 page loads per run). It checked: horizontal overflow, elements past the viewport, tap targets under 44px, broken images, clipped text, and the bottom nav covering content when scrolled to the bottom. The Playwright MCP was available and was used for screenshots of the items the previous session did not view. The audit is a DOM measurement, not a human look; screenshots covered only the cases listed below.

| Page or state | Widths x themes | Result |
|---|---|---|
| Home, Lists, List, Calendar, Settings, Not found, Item not found | 320/390/430/768/1280 x light/dark | No overflow, no nav overlap, no broken images |
| Item page with link; purchased item page (no link); new-item item page (no target) | same | Same |
| New item form with suggestion; edit form with target set; item page after "Suggest a target" | same | Same |
| Purchases | same | Purchased-item link was 20px tall: **fixed** (see below) |
| Calendar day buttons | 320 only | 40px wide (7 columns in 288px). **Not fixed**: cannot reach 44px at 320 without horizontal scroll; height is 56px; at 390 and wider they are 44px or more. Accepted, noted |
| Item page header link "View at revicedenim.com" | 320 | Text was clipped by 4px (truncate): **fixed** (now wraps) |

False positives from the audit, confirmed by reading the code: the visually hidden "Skip to content" link and the hidden "Theme" legend (intentional screen-reader-only text), and the theme radios (13px inputs inside 44px labels).

**Screenshots viewed (MCP):** 390 dark item page with the suggestion card open (OK); 390 light item page of a purchased item with no link (found the empty-history defect below). Earlier sessions viewed the add-item form at 390 light and dark and 1280 dark, and the item page at 1280 light. Not viewed by eye: 1280 light add-item form, 768 anything, 320 anything (covered by the DOM audit only).

**Bugs found and fixed**
1. Purchases page: product name link only 20px tall. Regression: `e2e/layout.spec.ts` "purchase links are comfortable tap targets" (failed at 20px before the fix).
2. Item page: a purchased or skipped item with no price history showed an empty chart and "add it below" with no form below. Now the chart is hidden until there is history and the text says "No prices were recorded for this item." Regression: `suggestedTarget.test.tsx` "item page empty price history" (failed before the fix).
3. Retailer link text clipped at 320. Now wraps.

**Added guard:** `e2e/layout.spec.ts` checks for horizontal overflow at 320 and 390 on nine routes.

## 2026-11-23 — Auto price check

**Real-world check (once, one request per link, 4 second gaps, no retries, nothing saved).** Run from the developer's own machine through the compiled `api/` code, not through Vercel, so production (datacenter addresses) may behave differently. robots.txt was read first each time.

| Retailer | Result | Needs |
|----------|--------|-------|
| Revice (jeans) | Worked: $68.00 from meta tags, variant not confirmed (no JSON-LD variant proof) | Nothing; matches the owner-entered sale price |
| Revice (tank) | Worked: $34.00, variant not confirmed | Nothing; matches the owner-entered sale price |
| Nordstrom (UGG) | Page fetched, no price Snag can read (`no-price`; likely drawn by JavaScript) | Manual entry |
| SKIMS (shorts) | Page fetched, `no-price` | Manual entry |
| Sephora (KAYALI) | Blocked by the store (typed `blocked`); not retried | Manual entry |
| Aritzia | Not checked: the hoodie is bought and has no link now | n/a |

No per-retailer parser was added; none of the failures was diagnosed further to avoid more requests.

**UI:** product page at 390px in light and dark viewed with the Playwright MCP (the dev server has no `/api`, so the failure state was shown); check all and success states covered by mocked e2e. Axe: product page after a failed check and the list page, light and dark, 0 violations. Not verified: real iPhone Safari, the deployed function on Vercel.
