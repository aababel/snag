# Session Handoff

_Overwrite this file at the end of every session. Keep it short and actionable._

## Last Session

- **Date:** 2026-11-19
- **Branch:** `chore/playwright-mcp` (from `main` at 1e144a6), PR into `main` open and unmerged.
- **Goal:** Configure the project Playwright MCP for visual QA.

## Done

- Confirmed PR #2 merged.
- Chose `@playwright/mcp@0.0.86` (npm `latest`, published 2026-11-18). Read the README security and options sections.
- Added `.mcp.json` (project scope): `npx -y @playwright/mcp@0.0.86 --isolated --allowed-origins http://localhost:5173`. No secrets, unrestricted-file-access, caps, or code-execution options.
- Installed Playwright Chromium (`npx -y playwright@1.66.0-alpha-2026-11-18 install chromium`: Chrome for Testing 159.0.8154.6 plus headless shell). The command also pruned older cached Playwright browsers.
- Updated `docs/SKILLS.md`, `CLAUDE.md` (Skills note, layout), status docs.

## Not Done

- **Screenshots (390x844 and 1280x800, light and dark) were NOT taken.** `claude mcp list` shows the `playwright` server as "Pending approval", so its tools are unavailable in this session. Placeholder appearance remains unverified.

## Next Step

1. User runs `claude` in this repo and approves the project `playwright` MCP server (restart the session if needed).
2. In that session: start `npm run dev -- --port 5173 --strictPort` (the allowed origin is exactly `http://localhost:5173`), take the four screenshots, inspect for overflow, contrast, and safe-area clipping, and record findings. Then tick the visual-verification note.
3. After that, M1 app shell (use `frontend-design`), then Playwright Test and Vercel.

## Open Questions

- Keep 0.0.86 (published the day it was pinned) or pin 0.0.85 (2026-11-09)?
- Add `--headless`?
- Default Christmas 2026 budget; tax/shipping model; recommendation thresholds; Node upgrade; branch protection requiring CI.

## Gotchas

- Allowed origin is `http://localhost:5173` only; Vite's default port. A different dev port will be blocked.
- `--allowed-origins` is not a security boundary and ignores redirects; Playwright MCP is not a security boundary.
- Screenshots must not be saved into the repo.
