# Project Status — Snag

_Last updated: 2026-11-18_

## Summary

Documentation is initialized and committed (0424239) with the product definition, stack, architecture principles, workflow rules, and seed dataset. **No application code exists.** The repo has two commits on `main`, pushed to the private GitHub repo `aababel/snag`.

## Current Phase

Phase 0 — Setup and planning complete. Next: Phase 1 — Foundation.

## Component Status

| Area | Status | Notes |
|------|--------|-------|
| Repo / git | 2 commits on `main` (latest 16f8864), pushed | Remote `origin` = https://github.com/aababel/snag (private) |
| CLAUDE.md | Done | Master instructions merged 2026-11-18 |
| Docs | Done | PROJECT_STATUS, SESSION_HANDOFF, ROADMAP, PRODUCT_REQUIREMENTS, ARCHITECTURE, DECISIONS, SKILLS |
| Skills | frontend-design vendored | `.claude/skills/frontend-design/`; policy in `docs/SKILLS.md`. Confirmed listed in the session started after install (2026-11-18) |
| Application | Not started | Next task: foundation setup |
| Tests / CI | Not started | CI to be added after foundation |
| Deployment | Not started | Vercel planned |

## Tech Stack (decided)

React, TypeScript (strict), Vite, Tailwind CSS, React Router, localStorage behind a typed abstraction, Vitest, React Testing Library, Playwright, ESLint, Prettier, npm, GitHub Actions, Vercel. Versions to be verified at install time.

## Recent Changes

- 2026-11-18: Created CLAUDE.md and docs scaffolding.
- 2026-11-18: Replaced generic defaults with Snag product, stack, workflow, testing, and continuity rules; added PRODUCT_REQUIREMENTS, ARCHITECTURE, DECISIONS.
- 2026-11-18: Created private GitHub repo `aababel/snag`, added `origin`, pushed `main` (16f8864).
- 2026-11-18: Initial commit 0424239 (docs, CLAUDE.md, frontend-design skill); skill confirmed listed in a new session.
- 2026-11-18: Vendored `frontend-design` skill (upstream commit e4bb5d9); added `docs/SKILLS.md` and a Skills section in CLAUDE.md.

## Known Issues / Blockers

- None. CI, branch protection, and Vercel are not set up yet (M1).

## Open Questions

- Tax/shipping entry model and default budget amount for Christmas 2026 (decide during data-model design).
- Exact default thresholds for BUY NOW / CONSIDER / WAIT (decide with the pricing module).
