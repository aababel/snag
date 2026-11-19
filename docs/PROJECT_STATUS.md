# Project Status — Snag

_Last updated: 2026-11-18_

## Summary

Documentation is initialized with the product definition, stack, architecture principles, workflow rules, and seed dataset. **No application code exists.** The repo has no commits and no remote.

## Current Phase

Phase 0 — Setup and planning (docs done; awaiting initial commit approval). Next: Phase 1 — Foundation.

## Component Status

| Area | Status | Notes |
|------|--------|-------|
| Repo / git | Initialized, no commits | No remote; intended private GitHub repo `snag` |
| CLAUDE.md | Done | Master instructions merged 2026-11-18 |
| Docs | Done | PROJECT_STATUS, SESSION_HANDOFF, ROADMAP, PRODUCT_REQUIREMENTS, ARCHITECTURE, DECISIONS |
| Skills | frontend-design vendored | `.claude/skills/frontend-design/`; policy in `docs/SKILLS.md`. Not yet confirmed loadable: not registered in the session that installed it; verify in a fresh session |
| Application | Not started | Next task: foundation setup |
| Tests / CI | Not started | CI to be added after foundation |
| Deployment | Not started | Vercel planned |

## Tech Stack (decided)

React, TypeScript (strict), Vite, Tailwind CSS, React Router, localStorage behind a typed abstraction, Vitest, React Testing Library, Playwright, ESLint, Prettier, npm, GitHub Actions, Vercel. Versions to be verified at install time.

## Recent Changes

- 2026-11-18: Created CLAUDE.md and docs scaffolding.
- 2026-11-18: Replaced generic defaults with Snag product, stack, workflow, testing, and continuity rules; added PRODUCT_REQUIREMENTS, ARCHITECTURE, DECISIONS.

- 2026-11-18: Vendored `frontend-design` skill (upstream commit e4bb5d9); added `docs/SKILLS.md` and a Skills section in CLAUDE.md.

## Known Issues / Blockers

- `frontend-design` returned "Unknown skill" in the installing session (`.claude/skills/` did not exist at session start). Confirm it appears in a new session.
- All files uncommitted; repo has no commits (commit requires user approval).
- No GitHub remote yet (create private repo `snag` when the user is ready).

## Open Questions

- Tax/shipping entry model and default budget amount for Christmas 2026 (decide during data-model design).
- Exact default thresholds for BUY NOW / CONSIDER / WAIT (decide with the pricing module).
