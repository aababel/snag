# Session Handoff

_Overwritten after every task of the unattended MVP build._

- **Date:** 2026-11-19
- **Branch:** `feat/mvp-build` (one draft PR into `main`). Never merge from this session.
- **Plan:** 8-task list (design, shell, Playwright, M2 core, M3 lists/products, M4 dashboard/calendar/purchases, M5 import/export/a11y/e2e, docs).

## Done

- Task 1: `docs/DESIGN.md` (plan, tokens, measured contrast). frontend-design skill loaded.
- Task 2: app shell. Tailwind tokens, self-hosted Newsreader + Instrument Sans, light/dark with system default and persisted override (`snag:theme`), react-router, bottom tab bar under 1024px, sidebar from 1024px, placeholder pages. Viewed at 390x844 and 1280x800, light and dark: no overflow, fonts loaded, theme persists across reload.

- Task 3: Playwright Test (`playwright.config.ts`, `e2e/smoke.spec.ts`; desktop and mobile projects). Passed 3/3 locally using the installed Edge (`channel: msedge` when not in CI). CI `e2e` job installs Playwright Chromium.

- Task 4: M2 core logic in `src/domain/` (money, ids, dates, zod schema + integrity checks, pricing/observations, recommendation engine, budget summary, product state + purchases, Christmas 2026 seed). 161 tests; domain coverage 99.55% statements, 96.98% branches (threshold 80 enforced by `npm run test:coverage`). Provisional ADRs recorded.

- Task 5: M3. `src/data/` (pure mutations, `DataProvider` with seed-on-first-run, serialized writes, error/loading states), lists CRUD, product add/edit/delete/skip, product cards with monogram fallback, manual price entry with dates, availability, accessible SVG price chart + dated table. Seed totals asserted in `budget.test.ts` (67995 / 57995 / 57100). 203 tests; domain coverage 99.57% stmts / 97.72% branches. Viewed at 390x844 (light list, dark product) and 1280x800 (light and dark list); fixed a chart label collision and long ISO dates in reasons.

- Task 6: M4. Dashboard (prose summary, budget meter, Today, Needs your attention), calendar month grid + task checklist (own checks vs confirmed promotions with source), purchase recording with discount/tax/shipping/return deadline and undo, Purchases page, budget + consider margin in Settings. 231 tests; domain coverage 99.22% stmts / 96.8% branches. Viewed: Home 390 light and 1280 dark, Calendar 390 light, Purchases 1280 dark (QA data injected into localStorage). A test found duplicate checkbox ids when a task rendered twice; fixed with `useId` and de-duplicated calendar lists.

- Task 7: M5. Backup export and validated import with confirmation (`settings/backup.ts`, `DataTransfer.tsx`), axe pass (`e2e/a11y.spec.ts`: 9 routes x light/dark plus 2 interaction states; axe sanity-checked against a deliberate violation; 0 violations, nothing needed fixing), critical-flow e2e (add item, price, Buy now, purchase, reload, export, wipe, restore). 242 unit tests, 52 e2e (desktop + mobile Edge profiles). Real mobile Safari is untested.

## Next

Task 8: README, CHANGELOG, ARCHITECTURE, npm audit.

## Unverified

- Real mobile Safari and real safe-area insets.
- Tabular numerals in Instrument Sans (check when money UI exists).

## Setting up a new device

`gh auth login`, clone, `npm ci`, `npm run dev -- --port 5173 --strictPort`. Approve the project `playwright` MCP server in Claude Code.
