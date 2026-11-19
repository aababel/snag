# Changelog

All notable changes to Snag. Dates are absolute. The format follows [Keep a Changelog](https://keepachangelog.com/); there is no released version yet.

## [Unreleased]

### Added

- 2026-11-19: Design brief and verified tokens (`docs/DESIGN.md`); app shell with routing, responsive navigation, self-hosted fonts, and a persisted light/dark theme.
- 2026-11-19: Domain core: integer-cent money helpers, stable ids, zod schemas with integrity checks, append-only price observations, recommendation engine with reasons, centralized budget and savings math, product state transitions, purchase records, and the Christmas 2026 seed.
- 2026-11-19: Lists and items (create, edit, skip, delete), item cards with image fallback, manual price entry with observation dates, availability, and an accessible SVG price history chart.
- 2026-11-19: Home dashboard, shopping calendar with a task checklist (your own checks kept separate from confirmed promotions), purchase recording with discount, tax, shipping, and return deadline, and an optional budget.
- 2026-11-19: JSON backup export and validated, confirmed import.
- 2026-11-19: Playwright smoke, accessibility (axe), and critical-flow tests; CI end-to-end job.

### Known limitations

- Real mobile Safari and real device safe-area insets are untested.
- Data lives in one browser; there is no sync.
- Recommendation thresholds, budget handling, and the data model are provisional pending owner review (see `docs/DECISIONS.md`).
