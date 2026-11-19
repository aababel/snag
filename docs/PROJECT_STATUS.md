# Project Status — Snag

_Last updated: 2026-11-19_

## Summary

Documentation is initialized and committed (0424239) with the product definition, stack, architecture principles, workflow rules, and seed dataset. **Only a placeholder app exists** (name and tagline screen) plus storage plumbing; no domain models or features. The repo has two commits on `main`, pushed to the private GitHub repo `aababel/snag`.

## Current Phase

Phase 1 — Foundation in progress. PR #1 merged; storage plumbing on `feat/storage`.

## Component Status

| Area | Status | Notes |
|------|--------|-------|
| Repo / git | `main` includes PR #1 (03d21ca); `feat/storage` open as a PR | Remote `origin` = https://github.com/aababel/snag (private) |
| CLAUDE.md | Done | Master instructions merged 2026-11-18 |
| Docs | Done | PROJECT_STATUS, SESSION_HANDOFF, ROADMAP, PRODUCT_REQUIREMENTS, ARCHITECTURE, DECISIONS, SKILLS |
| Skills / MCP | frontend-design vendored; Playwright MCP working (`@playwright/mcp@0.0.85`, msedge) | `.claude/skills/frontend-design/`; policy in `docs/SKILLS.md`. Playwright MCP in `.mcp.json`; verified 2026-11-19 by screenshotting the placeholder |
| Application | Placeholder UI + storage plumbing | Vite 8, React 19, strict TS 6, Tailwind 4; `src/app`, `src/features`, `src/shared/storage` (no domain models) |
| Tests / CI | Local tooling and CI done | Vitest + RTL (27 tests), ESLint, Prettier; CI (`.github/workflows/ci.yml`) passed on PR #1; Playwright pending |
| Deployment | Not started | Vercel planned |

## Tech Stack (decided)

React, TypeScript (strict), Vite, Tailwind CSS, React Router, localStorage behind a typed abstraction, Vitest, React Testing Library, Playwright, ESLint, Prettier, npm, GitHub Actions, Vercel. Versions to be verified at install time.

## Recent Changes

- 2026-11-19: M5 export/import, axe pass, critical-flow e2e.
- 2026-11-19: M4 dashboard, calendar/tasks, purchases UI (231 tests).
- 2026-11-19: M3 lists and products UI, data layer, seeded Christmas 2026 data (203 tests).
- 2026-11-19: M2 core logic merged into `feat/mvp-build` (`src/domain/`): 161 tests, domain coverage 99.55% statements / 96.98% branches.
- 2026-11-19: Playwright Test added with a smoke e2e; 3/3 local runs passed; CI e2e job added.
- 2026-11-19 (`feat/mvp-build`): design doc and tokens (`docs/DESIGN.md`); app shell with routing, responsive nav, fonts, persisted light/dark theme. Viewed in Playwright MCP at 390x844 and 1280x800, light and dark.
- 2026-11-19: Playwright MCP verified (`@playwright/mcp@0.0.85`, msedge). Placeholder screenshotted at 390x844 and 1280x800, light and dark: no horizontal or vertical overflow (scrollWidth equals viewport width, content height equals viewport height), heading and tagline centered, text contrast passes WCAG AA (about 7.8:1 light, 7.7:1 dark, computed from Tailwind neutral palette values, not measured by a tool). Safe-area padding is wired (`viewport-fit=cover`, `env(safe-area-inset-*)`) but resolves to 0 on desktop Edge, so real notch/home-indicator insets are unverified.
- 2026-11-19: PR #2 merged. Added project-scoped Playwright MCP config (`.mcp.json`) on `chore/playwright-mcp` (PR #3); installed Playwright Chromium.
- 2026-11-18: PR #1 merged; push-to-`main` CI run passed. Added the typed storage layer (`src/shared/storage/`) on `feat/storage`; 27 tests pass locally.
- 2026-11-18: Added CI workflow (checkout@v7, setup-node@v7, Node 22); opened PR #1 (`feat/foundation` into `main`); CI run passed all steps on GitHub.
- 2026-11-18: Scaffolded app and tooling on `feat/foundation`; typecheck, lint, format:check, test (1/1), and build all passed; dev server served the page (visual appearance not viewed in a browser).
- 2026-11-18: Created CLAUDE.md and docs scaffolding.
- 2026-11-18: Replaced generic defaults with Snag product, stack, workflow, testing, and continuity rules; added PRODUCT_REQUIREMENTS, ARCHITECTURE, DECISIONS.
- 2026-11-18: Created private GitHub repo `aababel/snag`, added `origin`, pushed `main` (16f8864).
- 2026-11-18: Initial commit 0424239 (docs, CLAUDE.md, frontend-design skill); skill confirmed listed in a new session.
- 2026-11-18: Vendored `frontend-design` skill (upstream commit e4bb5d9); added `docs/SKILLS.md` and a Skills section in CLAUDE.md.

## Known Issues / Blockers

- Safe-area insets are unverified on a real notched device or mobile Safari (desktop Edge reports 0). Visual QA of dark mode only covers `prefers-color-scheme` emulation; there is no manual theme toggle yet.
- Branch protection and Vercel are not set up yet (M1).
- TypeScript pinned to 6.0.3 and jsdom to 29.1.1 for compatibility; see DECISIONS.md.

## Open Questions

- Tax/shipping entry model and default budget amount for Christmas 2026 (decide during data-model design).
- Exact default thresholds for BUY NOW / CONSIDER / WAIT (decide with the pricing module).
