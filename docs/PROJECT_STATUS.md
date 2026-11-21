# Project Status — Snag

_Last updated: 2026-11-20_

## Summary

The MVP is on `main` and deployed at https://snag-ten-fawn.vercel.app/ (PRs #4 to #7 merged): shell and theming, domain core, lists and items with price history, retailer links, dashboard, calendar and tasks, purchases and budget, JSON backup and restore. Several rules are provisional pending owner review (see `docs/DECISIONS.md`). Tagged `v0.1.0` (2026-11-20). A stack of QA and hardening PRs (#10 to #18) awaits merge, then `v0.1.1`; see `docs/SESSION_HANDOFF.md`. The seed's two Revice reference prices were corrected to the regular prices (fresh installs only). Suggested targets are built on `feat/target-suggestions` (see Recent Changes).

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
| Tests | 479 unit and component tests (domain coverage 99.32% statements, 98.29% branches; `pricing.ts`, `recommendation.ts` and `budget.ts` 100/100); 88 e2e runs (44 specs per desktop and mobile profile, including axe, keyboard and layout) | Local e2e uses Edge; CI uses Chromium; unit tests run with `TZ=America/Los_Angeles` |
| CI | `check` and `e2e` jobs | Green on `main` for the PR #9 merge (2026-11-21 UTC); see the PRs for later runs |
| Deployment | Deployed | https://snag-ten-fawn.vercel.app/ on Vercel (`vercel.json`: SPA rewrite, `npm run build`, `dist`). Owner verified by hand on 2026-11-19: pages load, refresh on a non-home page works |

## Tech Stack

React 19, strict TypeScript, Vite, Tailwind 4, react-router, zod, lucide-react, @fontsource-variable (Newsreader, Instrument Sans), Vitest, React Testing Library, Playwright, @axe-core/playwright, ESLint, Prettier, npm, GitHub Actions. Exact versions are pinned in `package.json`.

## Recent Changes

2026-11-20: suggested targets (schema 3, new `suggestionDiscountPercent` setting, `suggestTarget` with 100% statement and branch coverage, UI on the item form and page; PR from `feat/target-suggestions`). Earlier the same day: seed Revice reference prices corrected, scratch screenshots removed, `docs/PRICE_NOTES.md` added (owner-entered prices and placeholder-target verdicts), roadmap reconciled. See `CHANGELOG.md`.

## Known Issues / Blockers

- Automated tests run in desktop and mobile-sized Edge/Chromium profiles only (no WebKit). Real iPhone Safari, including safe-area spacing and the export download, was verified by the owner by hand on 2026-11-19; there is no automated WebKit coverage.
- Provisional decisions awaiting owner review: recommendation rules, budget/tax/shipping handling, data model, backup format, calendar rules.
- Branch protection is not set up. TypeScript is pinned to 6.0.3 and jsdom to 29.1.1 (see DECISIONS.md).
- Two tabs: changes no longer overwrite each other, but a write from another tab can still land between a commit's read and write (no compare-and-swap in localStorage). No cross-device sync.

## Open Questions

- Are the provisional recommendation thresholds (CONSIDER up to target + 15%) right?
- Is the 7-day "recheck" note right, or should stale prices expire or change the verdict?
- Default Christmas 2026 budget (currently unset).
