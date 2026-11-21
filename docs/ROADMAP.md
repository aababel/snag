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

- [ ] All checks green (typecheck, lint, format, unit, build, e2e)
- [ ] Docs complete; `CHANGELOG.md` started
- [ ] MVP release tag (needs user approval)

## Backlog / Future

Price scraping, AI price prediction, push notifications, accounts, external shopping integrations, Supabase sync, CHANGELOG/ADR upkeep.
