# Session Handoff

_Overwrite this file at the end of every session. Keep it short and actionable._

## Last Session

- **Date:** 2026-11-18
- **Branch:** `main` (no commits yet, no remote)
- **Goal:** Install the `frontend-design` project skill and make the skills policy permanent.

## Done

- Cloned anthropics/skills (shallow, temp dir outside the repo) at commit e4bb5d960d87126ff3b3a8af1a104b7db67560ba. Reviewed `skills/frontend-design/`: only `SKILL.md` and `LICENSE.txt` (Apache-2.0); no scripts, network, shell, or hook requirements.
- Copied it to `.claude/skills/frontend-design/` (verified identical to upstream).
- Added a "Skills" section and layout entries to `CLAUDE.md`; created `docs/SKILLS.md`; updated `docs/PROJECT_STATUS.md`.
- Nothing else installed. No app code, commits, or remote.

## In Progress / Uncommitted

- Everything is uncommitted: `CLAUDE.md`, `docs/*`, `.claude/skills/`. Repo has no commits.

## Next Step

1. In a **new** Claude Code session, confirm `frontend-design` is listed (it was not registered in the installing session). If still missing, investigate before relying on it.
2. With user approval: initial `docs:` commit, then M1 foundation on `feat/foundation`.

## Open Questions

- Default Christmas 2026 budget; tax/shipping entry model; default recommendation thresholds.
- When to create the private GitHub repo `snag` and push.

## Gotchas

- Skill is vendored but unverified as loadable. Its text pushes bold, "distinctive" design and asks to confirm the subject with the client; Snag's brief is minimal and polished, so apply it within `docs/PRODUCT_REQUIREMENTS.md` design standards.
- Don't scaffold or commit without explicit approval; never invent a remote URL.
- Money is integer cents; seed prices are historical planning prices.
