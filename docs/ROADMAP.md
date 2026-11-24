# Roadmap — Snag

_Last updated: 2026-11-20. Milestone-based; check items only when verified complete._

## M0 — Setup and Planning

- [x] CLAUDE.md and docs scaffolding
- [x] Product definition, stack, architecture principles, seed dataset documented
- [x] Initial commit (0424239, 2026-11-18)
- [x] Create private GitHub repo `snag` and add remote (github.com/aababel/snag, private, 2026-11-18); `main` pushed

## M1 — Foundation

- [x] Scaffold Vite + React + strict TypeScript + Tailwind; verify current stable versions (2026-11-18)
- [x] ESLint, Prettier, Vitest, React Testing Library configured (2026-11-18)
- [x] Playwright configured (2026-11-19; smoke e2e passed 3/3 locally on desktop and mobile projects using Edge)
- [x] Typed storage abstraction (localStorage) with schema versioning (plumbing only, no domain models; 2026-11-18)
- [x] App shell: responsive navigation, light/dark theme (2026-11-19; viewed at mobile and desktop, light and dark)
- [x] `README.md` (install, run, test)
- [x] `.env.example` and `.gitignore`
- [x] GitHub Actions CI: typecheck, lint, format check, unit tests, build (on PRs and pushes to `main`); passed on PR #1 (2026-11-18). The push-to-`main` trigger has not run yet
- [x] Vercel deployment connected (https://snag-ten-fawn.vercel.app/, 2026-11-19)

## M2 — Pricing and Budget Core

- [x] Domain models, stable IDs, integer-cent money helpers (2026-11-19)
- [x] Price observation history (append-only); reference/observed/target/actual kept distinct (2026-11-19)
- [x] Centralized budget, savings, and threshold calculations (≥80% statement and branch coverage; 2026-11-20: budget.ts 100% statements / 90% branches, pricing and recommendation fully covered)
- [x] Configurable BUY NOW / CONSIDER / WAIT / UNKNOWN recommendation engine (2026-11-19)
- [x] Product state transitions and purchase records (tax, shipping) (2026-11-19)

## M3 — Lists and Products

- [x] Shopping lists CRUD; products with image, retailer link, color, size, price (2026-11-19)
- [x] Product cards and list views; empty/loading/error states (2026-11-19)
- [x] Manual price entry with observation dates (2026-11-19)
- [x] Seed Christmas 2026 dataset (7 items; see PRODUCT_REQUIREMENTS) (2026-11-19)

## M4 — Dashboard, Calendar, Purchases

- [x] Dashboard: spending, budget, savings, upcoming tasks (2026-11-19)
- [x] Shopping calendar and daily task checklist (2026-11-19)
- [x] Purchase tracking UI (2026-11-19)

## M5 — Data Portability and Polish

- [x] JSON export; JSON import with runtime validation and tests (2026-11-19)
- [ ] Accessibility and mobile Safari pass (axe: 0 violations on all routes, light and dark, desktop and mobile Chromium/Edge profiles; automated tests cover desktop only; real iPhone Safari verified by the owner by hand on 2026-11-19, see PROJECT_STATUS)
- [x] Critical-path Playwright e2e tests (2026-11-19)

## M6 — MVP Release

- [x] All checks green (typecheck, lint, format, unit, build, e2e; run locally and green in CI on `main`, 2026-11-20)
- [x] Docs complete (2026-11-20: README setup run from a clean clone; ARCHITECTURE, DESIGN, PRODUCT_REQUIREMENTS, ROADMAP, CHANGELOG and PROJECT_STATUS checked against the code; owner review of provisional decisions is separate and still pending)
- [x] MVP release tag `v0.1.0` (pushed 2026-11-20 on merge commit 37c677a)

## Post-MVP

- [x] Suggested targets: pure `suggestTarget`, setting, schema 3 migration, item form and item page UI (2026-11-20; unit, component, migration and e2e tests; visual check noted in SESSION_HANDOFF)

- [x] Auto price check, pulled forward on 2026-11-23 (user-triggered Check price / Check all, `/api/check-price`, schema 6; unit, component, runtime and mocked e2e tests; see DECISIONS). Not verified: the deployed Vercel function, and retailer behaviour from Vercel's network.

- [x] Cross-device sync with Supabase, pulled forward on 2026-11-23 (schema and RLS migration, auth, local-first sync engine, first sign-in choices, status UI; unit, component and mocked-backend e2e tests; SQL and RLS run on a local Postgres engine). **UNVERIFIED against the real Supabase project**: apply the migration and follow `docs/SUPABASE_SETUP.md`.

## Backlog / Future

- [ ] Before Black Friday: enable the deployed check on the preview, try one item, set `PRICE_CHECK_ALLOWED_HOSTS`.
- [ ] Scheduled checks (PROPOSED in DECISIONS: Vercel cron plus the secret key server-side), alerts, and a durable rate limit.
- [ ] Edit a recorded purchase (needed to fill in the hoodie's price paid without undo and re-record).

Images backlog (not built):

- [ ] Upload an image as a fallback when a store blocks the image finder. Acceptance: the item form accepts an image file; it is resized in the browser and stored in the product's image field as a small data or hosted image without breaking backup export and import limits (decide the format first); an e2e covers choose, preview, save and remove.
- [ ] Protect `/api/link-preview` from abuse if it is ever hit by strangers. Acceptance: a rate limit or a shared secret, or an allowed-hosts list set in Vercel; a test for the rejection.

Purchases backlog (not built):

- [ ] Edit a recorded purchase. Acceptance: from "Your purchase" the owner can change the price paid, tax, shipping, date, return deadline, retailer and note with the same form behavior as recording (price paid required, no discount field, live saving against the reference price); total paid and the Where you stand figures update; focus returns to the heading; a unit test covers the mutation and an e2e covers the flow.

Calendar backlog (found 2026-11-20; not built):

- [ ] Reschedule a task. Acceptance: from a task row, change its due date (or clear it); the calendar dots, "Due today", "Coming up" and "Overdue" update immediately; a completed task keeps its completion time; works by keyboard; a unit test covers the mutation and an e2e covers the flow. No date is ever pre-filled for a promotion.
- [ ] Past activity. Acceptance: a completed task shows when it was completed; "Done" is ordered newest first by completion time; the list is limited (for example the last 30 days) with a way to see more; empty state when nothing is done.
- [ ] Selected day follows the date. (Now on Home.) Acceptance: if the page is left open past local midnight and the selected day is still the old "today", it moves to the new today; if the user picked another day it is left alone; a test with the injected clock covers it.

AI price prediction, push notifications, accounts, external shopping integrations, CHANGELOG/ADR upkeep.
