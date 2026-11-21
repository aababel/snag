# Project Status — Snag

_Last updated: 2026-11-20_

## Summary

The MVP is on `main` and deployed at https://snag-ten-fawn.vercel.app/: shell and theming, domain core, lists and items with price history, retailer links, suggested targets, dashboard, calendar and tasks, purchases and budget, JSON backup and restore. Tagged `v0.1.0` and `v0.1.1`. Several rules are provisional pending owner review (see `docs/DECISIONS.md`).

## Current Phase

MVP released as `v0.1.0`. Open: owner review of the provisional rules, targets and budget, and the roadmap's accessibility/mobile Safari and docs-complete items. The owner verified the deployed app on a real iPhone in Safari by hand (2026-11-19).

## Component Status

| Area | Status | Notes |
|------|--------|-------|
| Repo / git | `main` holds the MVP | Remote `origin` = github.com/aababel/snag (private). PRs #4 to #7 merged |
| Domain (`src/domain`) | Done | Money, ids, dates, zod schemas and integrity, pricing, recommendation, budget, state, seed. Coverage 99.32% statements, 97.43% branches |
| Data (`src/data`) | Done | Pure mutations; provider with seed on first run, validation, serialized saves applied to freshly read data, cross-tab reload, error states, backup before any reset |
| Features | Done (MVP) | Dashboard, lists, items, price history chart, calendar and tasks, purchases and budget, settings, backup |
| Design | Done | `docs/DESIGN.md`; tokens in `src/app/index.css`; contrast measured |
| Tests | 536 unit and component tests (domain coverage 99.39% statements, 98.44% branches); 90 e2e runs (45 specs per desktop and mobile profile, including axe, keyboard and layout) | Local e2e uses Edge; CI uses Chromium; unit tests run with `TZ=America/Los_Angeles` |
| CI | `check` and `e2e` jobs | Green on `main` after the QA stack merged; see the PR for this branch |
| Deployment | Deployed | https://snag-ten-fawn.vercel.app/ on Vercel (`vercel.json`: SPA rewrite, `npm run build`, `dist`). Owner verified by hand on 2026-11-19: pages load, refresh on a non-home page works |

## Tech Stack

React 19, strict TypeScript, Vite, Tailwind 4, react-router, zod, lucide-react, @fontsource-variable (Newsreader, Instrument Sans), Vitest, React Testing Library, Playwright, @axe-core/playwright, ESLint, Prettier, npm, GitHub Actions. Exact versions are pinned in `package.json`.

## Recent Changes

2026-11-20 (branch `feat/purchase-price-paid-and-summary`, one PR into `main`): the purchase form takes the price you paid (no discount field, never pre-filled) and shows the saving live; schema 4 migrates every existing purchase with its total paid unchanged; Home and Purchases share a "Where you stand" block with Spent, Saved and a to-go table that adds up. See `CHANGELOG.md` and `docs/DECISIONS.md`.

## Known Issues / Blockers

- Automated tests run in desktop and mobile-sized Edge/Chromium profiles only (no WebKit). Real iPhone Safari, including safe-area spacing and the export download, was verified by the owner by hand on 2026-11-19; there is no automated WebKit coverage.
- Provisional decisions awaiting owner review: recommendation rules, budget/tax/shipping handling, data model, backup format, calendar rules.
- Branch protection is not set up. TypeScript is pinned to 6.0.3 and jsdom to 29.1.1 (see DECISIONS.md).
- Two tabs: changes no longer overwrite each other, but a write from another tab can still land between a commit's read and write (no compare-and-swap in localStorage). No cross-device sync.

## Open Questions

- Are the provisional recommendation thresholds (CONSIDER up to target + 15%) right?
- Is the 7-day "recheck" note right, or should stale prices expire or change the verdict?
- Default Christmas 2026 budget (currently unset).
