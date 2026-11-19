# Session Handoff

_Overwritten after every task of the unattended MVP build._

- **Date:** 2026-11-19
- **Branch:** `feat/mvp-build` (one draft PR into `main`). Never merge from this session.
- **Plan:** 8-task list (design, shell, Playwright, M2 core, M3 lists/products, M4 dashboard/calendar/purchases, M5 import/export/a11y/e2e, docs).

## Done

- Task 1: `docs/DESIGN.md` (plan, tokens, measured contrast). frontend-design skill loaded.
- Task 2: app shell. Tailwind tokens, self-hosted Newsreader + Instrument Sans, light/dark with system default and persisted override (`snag:theme`), react-router, bottom tab bar under 1024px, sidebar from 1024px, placeholder pages. Viewed at 390x844 and 1280x800, light and dark: no overflow, fonts loaded, theme persists across reload.

## Next

Task 3: Playwright Test config + smoke e2e (3 local runs before adding CI job).

## Unverified

- Real mobile Safari and real safe-area insets.
- Tabular numerals in Instrument Sans (check when money UI exists).

## Setting up a new device

`gh auth login`, clone, `npm ci`, `npm run dev -- --port 5173 --strictPort`. Approve the project `playwright` MCP server in Claude Code.
