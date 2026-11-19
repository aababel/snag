# Session Handoff

_Overwrite this file at the end of every session. Keep it short and actionable._

## Last Session

- **Date:** 2026-11-18
- **Branch:** `feat/foundation`, PR #1 into `main` (https://github.com/aababel/snag/pull/1), open and unmerged.
- **Goal:** Add the GitHub Actions CI workflow and open the PR.

## Done

- Added `.github/workflows/ci.yml`: triggers on `pull_request` and push to `main`; `contents: read`; per-ref concurrency with cancel-in-progress; one `ubuntu-latest` job using `actions/checkout@v7` and `actions/setup-node@v7` (Node 22, npm cache) running `npm ci`, typecheck, lint, format:check, test, build.
- `actionlint` was not installed, so the workflow was not linted locally.
- Opened PR #1. CI run on the PR passed every step on GitHub.

## In Progress / Uncommitted

- Nothing. Awaiting the user's review and merge of PR #1.

## Next Step

User reviews and merges PR #1 (merging is the user's call). Then the next M1 task: typed storage abstraction (localStorage) with schema versioning, followed by app shell, Playwright, and Vercel.

## Open Questions

- Default Christmas 2026 budget; tax/shipping entry model; default recommendation thresholds.
- Upgrade Node (>=22.22.2) and revisit TypeScript 7 / jsdom 31 later.
- Branch protection on `main` (require the CI check) once merged.

## Gotchas

- The push-to-`main` trigger has not run yet; confirm after the merge.
- Placeholder screen appearance has still not been viewed in a browser.
- Prettier ignores `docs/`, `CLAUDE.md`, `.claude/`.
- `src/features/.gitkeep` is a placeholder; remove when the first feature lands.
