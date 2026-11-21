# CLAUDE.md — Snag

The repository is the canonical source of truth. Never rely on chat or conversation memory for continuity; if it isn't in the docs or git, the next session won't know it. Detail lives in `docs/`; this file stays short.

## Project

- **Snag** — _Know when to snag it._ A premium, mobile-first shopping-intelligence and gift-planning web app: shopping lists, manual price tracking, BUY NOW / CONSIDER / WAIT / UNKNOWN recommendations, shopping calendar and tasks, purchase and budget tracking.
- First user is the repo owner; first dataset is the Christmas 2026 gift list. Must also support general year-round shopping (birthdays, anniversaries, holidays, wishlists).
- Full scope, MVP features, non-goals, and seed dataset: `docs/PRODUCT_REQUIREMENTS.md`.
- Never fabricate live retailer prices or guaranteed sale dates.
- **Phase:** MVP merged to `main`, deployed on Vercel and tagged `v0.1.0`; post-MVP target suggestions and QA hardening follow. Current state and next steps: `docs/PROJECT_STATUS.md`, `docs/SESSION_HANDOFF.md`, `docs/ROADMAP.md`.

## Stack

React, TypeScript (strict), Vite, Tailwind CSS, React Router (when needed), localStorage behind a typed data-access layer (MVP), Vitest, React Testing Library, Playwright, ESLint, Prettier, npm, GitHub Actions CI, Vercel hosting. No backend or database for the MVP; Supabase is the planned future migration for cross-device sync. Use current stable, compatible versions verified at install time; add dependencies deliberately and sparingly. Rationale and architecture rules: `docs/ARCHITECTURE.md`, `docs/DECISIONS.md`.

## Session Start (every session)

1. Confirm repo and current branch; run `git status` (and `git log --oneline -10` if needed).
2. Read this file, `docs/PROJECT_STATUS.md`, `docs/SESSION_HANDOFF.md`, and the relevant `docs/ROADMAP.md` tasks.
3. Identify uncommitted work and possible conflicts. Never overwrite another session's uncommitted work. If docs and git disagree, trust git and fix the docs.
4. Summarize the current state in a few lines, then state the plan before editing.

## Task End (every meaningful task)

1. Run appropriate verification and report results honestly. Never claim a check passed unless it was executed.
2. Update `docs/PROJECT_STATUS.md`, overwrite `docs/SESSION_HANDOFF.md`, and tick only genuinely finished items in `docs/ROADMAP.md`.
3. Record significant architectural decisions in `docs/DECISIONS.md`.
4. Report tests, failures, modified files, and git status.

Docs: `PROJECT_STATUS`, `SESSION_HANDOFF`, `ROADMAP`, `PRODUCT_REQUIREMENTS`, `ARCHITECTURE`, `DECISIONS` exist. `CHANGELOG.md` is introduced when there is something to log; `README.md` when the app is scaffolded. Behavior, setup, architecture, or API changes update docs in the same change. Dates are absolute (`2026-11-18`). Delete stale content rather than leaving it.

## Engineering Rules

- Smallest change that satisfies the request. No drive-by refactors or unrequested features.
- Organize by feature (dashboard, lists, products, pricing/recommendations, calendar/tasks, purchases/budgets, settings). Business logic stays out of presentation components.
- Money is **integer cents** everywhere; all pricing/budget math goes through one centralized calculation layer.
- Stable unique IDs for persisted entities. Keep historical price observations; never overwrite them. Keep reference price, observed price, projected sale target, and actual purchase total as distinct concepts.
- Runtime-validate all imported data; treat external input as untrusted. Handle errors explicitly, never swallow them.
- Clear, boring code; comments explain _why_. No secrets in the repo (`.env` gitignored, maintain `.env.example`).
- Ask before: deleting files, changing the data model, adding a major dependency, or anything hard to reverse.
- Design bar: polished, minimal, mobile-first, accessible, light and dark themes, good empty/loading/error states, works on mobile Safari and desktop. Avoid generic dashboard templates and excess gradients. Verify UI changes in the real app.

## Testing

- Required tests for core logic: budget totals, price thresholds, savings, purchase records, product state transitions, import/export validation.
- Bug fixes start with a failing regression test. Tests are deterministic (no real network or time) and test behavior, not implementation. Never skip, delete, or weaken a test to make it pass.
- Coverage target: at least 80% statements and branches for pricing and budget modules. No repo-wide requirement during foundation.
- A milestone is done only when all applicable checks have run: type check, ESLint, Prettier check, unit tests, production build, relevant Playwright e2e.
- CI (GitHub Actions) runs typecheck, lint, format check, unit tests, and build on pull requests and pushes to `main`; the workflow lives in `.github/workflows/ci.yml`.

## Git and GitHub

- Repo: `snag`, private on GitHub (`origin` = `https://github.com/aababel/snag.git`). Never invent or change a remote URL.
- `main` is the last integrated, verified state. Branches: `feat/*`, `fix/*`, `docs/*`, `refactor/*`. Conventional Commits, small and atomic. Don't commit directly to `main` once the repo has an initial commit.
- **Commit, push, open PRs, or merge only when the user explicitly authorizes it.** Review the diff and run relevant checks before committing. The user reviews before anything merges to `main`; PRs are preferred for substantial features.
- Keep the default `Co-Authored-By` attribution on commits Claude meaningfully contributes to. No fake collaborator accounts.
- Never commit API keys, credentials, tokens, `.env` secrets, local settings, or sensitive personal data. Never force-push `main` or rewrite shared history.
- No formal release process during development; milestone-based, with tags when the MVP is ready.
- Parallel sessions use separate branches or git worktrees; never two sessions in one working tree without coordination. Uncommitted changes do not sync to cloud sessions; commit/push (with approval) to share.

## Efficiency

Default to Sonnet at medium effort; cheaper model/low effort for genuinely simple tasks; high effort only for hard debugging or significant architecture decisions. Never silently switch to a more expensive model. No unnecessary subagents or exhaustive repo scans; read only what the task needs; keep chat responses concise and put detail in docs.

## Skills

Project skills live in `.claude/skills/`; the approved list, sources and update steps are in `docs/SKILLS.md`.
At the start of a task, name its category (UI design, React/TS, browser QA, git/review, docs-only) and load only the skills that category needs. Do not load skills for docs-only or trivial edits. If no skill fits, follow the rules in this file. Significant UI changes require real visual verification (run the app, view mobile and desktop, light and dark) and an honest report of anything not checked. Never install a skill, plugin, MCP server, or hook without approval.
UI work uses the project Playwright MCP (`.mcp.json`) for visual QA when its tools are available; if they are not, say so rather than claiming a visual check.

## Repository Layout

```
CLAUDE.md
README.md, CHANGELOG.md
package.json, vite.config.ts, playwright.config.ts, eslint/prettier/tsconfig configs
.env.example              no secrets; .env is gitignored
.claude/skills/           vendored project skills (see docs/SKILLS.md)
.mcp.json                 project MCP servers (Playwright; see docs/SKILLS.md)
.github/workflows/ci.yml  CI: typecheck, lint, format, unit tests, build, e2e
e2e/                      Playwright specs (smoke, a11y, critical flow, keyboard, layout, calendar)
docs/
  SKILLS.md               approved skills, sources, update steps
  PROJECT_STATUS.md       current state
  SESSION_HANDOFF.md      last session's handoff (overwritten each session)
  ROADMAP.md              milestones and tasks
  PRODUCT_REQUIREMENTS.md product scope, MVP, seed dataset
  ARCHITECTURE.md         architecture principles and structure
  DECISIONS.md            ADR log
  DESIGN.md               design tokens and visual direction
  QA_LOG.md               dated record of QA checks and results
  PRICE_NOTES.md          owner-entered prices and placeholder-target verdicts
src/
  app/                    shell, routing, storage context, theme tokens (index.css)
  domain/                 money, schema (zod), pricing, recommendation, budget, purchases, dates, seed
  data/                   DataProvider and pure mutations
  features/               calendar, dashboard, lists, products, purchases, settings (incl. backup)
  shared/                 storage (versioned localStorage layer), ui components, hooks (useToday), test helpers
```

Update this section as the structure grows.
