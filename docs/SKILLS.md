# Skills

_Last updated: 2026-11-19. Status values: INSTALLED, DEFERRED, REJECTED. Only INSTALLED items exist in the repo._

## Installed

| Skill | Source | Scope | Purpose | Invocation |
|---|---|---|---|---|
| frontend-design | github.com/anthropics/skills, `skills/frontend-design` (Apache-2.0, Anthropic), commit e4bb5d960d87126ff3b3a8af1a104b7db67560ba, vendored 2026-11-18 | Project, `.claude/skills/frontend-design/` | Distinct visual design, type, color, layout; avoids template looks | Automatic by description match; or ask "use frontend-design" |
| Playwright MCP | github.com/microsoft/playwright-mcp, npm `@playwright/mcp@0.0.86` (Microsoft), added 2026-11-19 | Project, `.mcp.json` | Browser automation for visual QA (screenshots at mobile/desktop, light/dark) | MCP tools after the user approves the project server. **Configured, Chromium installed, not yet verified working** |

Playwright MCP config: `npx -y @playwright/mcp@0.0.86 --isolated --allowed-origins http://localhost:5173`, pinned exactly, project-scoped only. 0.0.86 was published 2026-11-18, the day it was pinned; the package always depends on an alpha Playwright build (1.66.0-alpha-2026-11-18). Browser: Playwright's Chromium (Chrome for Testing 159.0.8154.6, chromium v1255) installed with `npx -y playwright@1.66.0-alpha-2026-11-18 install chromium`; that command also pruned older unused Playwright browsers from `~/Library/Caches/ms-playwright`. Security notes from the README: the server is **not a security boundary**; `--allowed-origins` is not a security boundary and does not affect redirects; `--isolated` keeps the browser profile in memory. Deliberately not used: `--secrets`, `--allow-unrestricted-file-access`, `--caps`, `--extension`, `--cdp-endpoint`, `--no-sandbox`, `--init-script`/`--init-page`. Option: add `--headless` to avoid a visible browser window. Revisit the pin on the next update (see Update procedure). Added 2026-11-19.

## Deferred (install when the milestone needs it)

| Item | When | Why deferred |
|---|---|---|
| `@axe-core/playwright` (npm dev dependency) | M1 e2e setup or M5 | Accessibility checks inside Playwright tests; a dependency, not a skill |
| vercel-labs `web-design-guidelines` | M5 accessibility pass | UI audit rules; verify whether it fetches remote content at run time |
| Anthropic `security-guidance` plugin | Before first PR or M5 | Ships hooks that run on edits and at Stop, which costs tokens; built-in `/security-review` may be enough |
| Anthropic `code-review` / `pr-review-toolkit` | Substantial PRs only | Multi-agent, token heavy |

## Rejected for now

- anthropics/skills `webapp-testing`: Python Playwright plus helper scripts; duplicates Playwright Test and Playwright MCP.
- vercel-labs `react-best-practices`: written for Next.js; Snag is Vite.
- `commit-commands` plugin: CLAUDE.md already defines the git workflow.
- Any token-optimization skill: CLAUDE.md Efficiency rules cover it.
- `typescript-lsp` plugin: needs a global language server; small gain.
- Whole third-party collections: overlap and context cost.

## Update procedure

1. Check the upstream repo for changes (read the diff of SKILL.md and any scripts).
2. Replace the vendored folder, record the date and upstream commit here.
3. Run one UI task as a smoke test; commit with `chore: update <skill>`.

## Security

Skills are instructions, but bundled scripts and hooks execute. Read everything before vendoring, pin versions, never run remote install scripts, keep skills project-scoped, and get approval for hooks, MCP servers, and global installs.
