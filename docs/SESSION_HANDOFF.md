# Session Handoff

_Overwrite this file at the end of every session. Keep it short and actionable._

## Last Session

- **Date:** 2026-11-19
- **Branch:** `chore/playwright-mcp` (PR #3). `main` is at 1e144a6 (PRs #1 and #2 merged).
- **Goal:** Make sure all work is on GitHub for continuing from another device.

## State

- **Open PR:** #3 `chore: add project-scoped Playwright MCP for visual QA` (`chore/playwright-mcp`), CI passed on e025aaa, unmerged. Merging is the user's call.
- **Merged:** #1 foundation scaffold and CI; #2 typed versioned storage layer.
- **Branches:** `main`, `chore/playwright-mcp`, `feat/foundation` (merged), `feat/storage` (merged); all in sync with origin. No stashes, no uncommitted work.
- **Done so far (M1):** Vite + React + strict TS + Tailwind scaffold, ESLint/Prettier/Vitest/RTL, README, CI, storage plumbing (no domain models), Playwright MCP config.
- **Not done:** the Playwright MCP has never run (pending approval), so the placeholder screen has not been viewed (390x844 and 1280x800, light and dark). App shell, Playwright Test, Vercel, branch protection.

## Next Step

1. Approve the project `playwright` MCP server, start the dev server on port 5173, and take the four screenshots; record findings.
2. Merge PR #3 (user).
3. M1 app shell: responsive navigation, light/dark theme. Use `frontend-design`; verify visually.

## Setting up a new device

1. Install Node 22.13 or newer.
2. `gh auth login`
3. `git clone https://github.com/aababel/snag` and `cd snag`
4. `npm ci`
5. Run `claude` in the repo and approve the project `playwright` MCP server (and sign in to Claude Code).
6. `npx -y playwright@1.66.0-alpha-2026-11-18 install chromium` (the version `@playwright/mcp@0.0.86` depends on; update if the pin in `.mcp.json` changes).
7. `npm run dev -- --port 5173 --strictPort` (the MCP only allows `http://localhost:5173`).

Does **not** travel through GitHub: uncommitted local changes, `node_modules`, Playwright browsers, MCP approvals, Claude Code login, and `.env` files (none exist yet). Start each session with `git fetch` and `git status`; use a separate branch or worktree per session.

## Open Questions

- Keep `@playwright/mcp@0.0.86` (published 2026-11-18) or pin 0.0.85? Add `--headless`?
- Default Christmas 2026 budget; tax/shipping model; recommendation thresholds.
- Node upgrade (>=22.22.2) and TypeScript 7 / jsdom 31; branch protection requiring CI.

## Gotchas

- Playwright MCP is not a security boundary; screenshots must not be saved into the repo.
- Storage has no domain models yet; changing the data model needs approval.
- `src/features/.gitkeep` remains until the first feature lands.
