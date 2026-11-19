# Session Handoff

_Overwrite this file at the end of every session. Keep it short and actionable._

## Last Session

- **Date:** 2026-11-18
- **Branch:** `feat/foundation` (from `main` at 16f8864)
- **Goal:** Scaffold the app foundation: Vite, React, strict TypeScript, Tailwind, lint/format/test tooling, README.

## Done

- Scaffolded by hand (not `create-vite`) with exact-pinned versions; see `docs/DECISIONS.md` for the TypeScript 6.0.3 and jsdom 29.1.1 choices.
- Placeholder screen (Snag + tagline, light/dark via system preference, safe-area padding, viewport-fit=cover).
- ESLint, Prettier, Vitest + RTL (jsdom); scripts: dev, build, typecheck, lint, format, format:check, test. One passing test.
- README, `.gitignore`, `.env.example`.
- Verified: typecheck, lint, format:check, test (1 passed), build, dev server returned 200 and served the page. Not viewed in a browser.

## In Progress / Uncommitted

- Nothing after the final docs commit. Branch push status: see `git status -sb`.

## Next Step

Next M1 task: typed storage abstraction (localStorage) with schema versioning, or the GitHub Actions CI workflow. Recommended: CI first (small, locks in the checks), then storage, app shell, Playwright, Vercel.

## Open Questions

- Default Christmas 2026 budget; tax/shipping entry model; default recommendation thresholds.
- Upgrade Node (>=22.22.2) and revisit TypeScript 7 / jsdom 31 later.

## Gotchas

- Local Node is 22.16.0. CI should use Node 22.13+ (22 LTS) so it matches the engines range.
- Prettier ignores `docs/`, `CLAUDE.md`, `.claude/`.
- `src/features/.gitkeep` is a placeholder; remove when the first feature lands.
- Not yet added: routing, storage, Playwright, CI, Vercel.
