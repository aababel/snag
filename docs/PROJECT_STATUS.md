# Project Status — Snag

_Last updated: 2026-12-03_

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
| Tests | 723 unit and component tests (domain coverage 99.41% statements, 98.44% branches), including the image finder's endpoint logic with injected network; 112 e2e runs (56 specs per desktop and mobile profile, including axe, keyboard, layout and mocked image finder) | Local e2e uses Edge; CI uses Chromium; unit tests run with `TZ=America/Los_Angeles`; no test reaches the network |
| CI | `check` and `e2e` jobs | Green on `main` after the QA stack merged; see the PR for this branch |
| Deployment | Deployed (static app plus one Vercel function, `/api/link-preview`) | https://snag-ten-fawn.vercel.app/ on Vercel (`vercel.json`: SPA rewrite, `npm run build`, `dist`). Owner verified by hand on 2026-11-19: pages load, refresh on a non-home page works |

## Tech Stack

React 19, strict TypeScript, Vite, Tailwind 4, react-router, zod, lucide-react, @fontsource-variable (Newsreader, Instrument Sans), Vitest, React Testing Library, Playwright, @axe-core/playwright, ESLint, Prettier, npm, GitHub Actions. Exact versions are pinned in `package.json`.

## Recent Changes

2026-12-03 (branch `fix/promotion-date-default`): the Add a task form starts with an empty date for retailer promotions. 1048 unit tests and 158 e2e runs pass locally (e2e on Playwright Chromium; Edge is not installed on this machine).

2026-11-23 (branch `feat/supabase-sync`): optional Supabase cloud sync (schema and RLS migration, email-link auth, local-first engine, first sign-in flows, status UI). Local-only behaviour is unchanged when no Supabase settings are present. **UNVERIFIED against a real project** until the owner applies the migration (`docs/SUPABASE_SETUP.md`). Scheduled price checks are only a PROPOSED ADR.

2026-11-23 (branch `feat/auto-price-check`): hoodie correction (MEGA Fit, bought, price paid unknown; schema 5); user-triggered auto price check (`/api/check-price`, Check price, Check all, schema 6 provenance and check log). 941 unit tests and 128 e2e runs pass locally. The deployed function is unverified. See `CHANGELOG.md`, `docs/QA_LOG.md`, `docs/SESSION_HANDOFF.md`.

2026-11-20 (branch `feat/day2-polish`, one PR): automatic budget; purchase information only on Purchases (with Returns closing soon); Calendar merged into Home; Spent and Saved per list; purchased cards show what was paid; automatic product images through `/api/link-preview`, Snag's first server-side piece. See `CHANGELOG.md`, `docs/DECISIONS.md` and `docs/SESSION_HANDOFF.md`.

## Known Issues / Blockers

- Automated tests run in desktop and mobile-sized Edge/Chromium profiles only (no WebKit). Real iPhone Safari, including safe-area spacing and the export download, was verified by the owner by hand on 2026-11-19; there is no automated WebKit coverage.
- `/api/link-preview` is public and not rate limited; retailers may block it (see DECISIONS). It was not exercised against any real store.
- Provisional decisions awaiting owner review: recommendation rules, budget/tax/shipping handling, data model, backup format, calendar rules.
- Branch protection is not set up. TypeScript is pinned to 6.0.3 and jsdom to 29.1.1 (see DECISIONS.md).
- Two tabs: changes no longer overwrite each other, but a write from another tab can still land between a commit's read and write (no compare-and-swap in localStorage). Cross-device sync is optional and still unverified against a real Supabase project.

## Open Questions

- Are the provisional recommendation thresholds (CONSIDER up to target + 15%) right?
- Is the 7-day "recheck" note right, or should stale prices expire or change the verdict?
- Default Christmas 2026 budget (currently unset).
