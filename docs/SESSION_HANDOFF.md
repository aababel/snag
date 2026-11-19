# Session Handoff

_Final report of the unattended MVP build. Overwritten each session._

- **Date:** 2026-11-19
- **Branch:** `feat/mvp-build`, draft PR #4 into `main`. Not merged, not deployed, no tag.
- **Model/effort:** Sonnet 5.5, no subagents.

## Tasks

All 8 completed, none skipped.

1. Design doc (`docs/DESIGN.md`): plan reviewed against the brief, tokens with measured contrast. The frontend-design skill loaded.
2. App shell: tokens, self-hosted Newsreader and Instrument Sans, light/dark with system default and persisted override, router, tab bar under 1024px and sidebar above, safe-area handling.
3. Playwright Test: smoke e2e passed 3 of 3 locally before the CI job was added.
4. M2 core logic: money, ids, dates, zod schemas, pricing and observations, recommendation engine, budget math, state transitions, purchases, seed.
5. M3: data layer, lists and items, cards, price entry, availability, SVG chart. Seed totals asserted (67995 / 57995 / 57100).
6. M4: dashboard, calendar and tasks, purchase recording, budget settings.
7. M5: export and validated import, axe pass, critical-flow e2e.
8. Docs: README, CHANGELOG, ARCHITECTURE current; `npm audit`: 0 vulnerabilities (all and production-only).

## Numbers

- Unit and component tests: 247 pass. Domain coverage: 99.22% statements, 96.8% branches (threshold 80 enforced in `npm run test:coverage`).
- E2E: 52 runs pass locally (Edge) and in CI (Chromium), including axe on 9 routes x light/dark plus 2 interaction states. Axe was checked against a deliberately broken page, so zero violations is a real result.
- CI: `check` and `e2e` jobs green on the last pushed commit before this docs commit; see the PR for the final run.

## Provisional decisions (all in `docs/DECISIONS.md`, marked owner review)

- Recommendation: BUY_NOW at or below target; CONSIDER up to target + 15% (rounded half up, per-item override, global margin setting); WAIT above; UNKNOWN with no price or no target; out of stock is never BUY_NOW; purchased or skipped items get none; every result has a reason.
- Budget unset by default; tax, shipping, discount optional and never estimated; totals exclude tax and shipping unless entered.
- Data model: one `data` document, schema version 1, strict integrity checks; seed purchase date for the backpack is `null` (not provided); Revice Westside Tank size left unset.
- Calendar: your own checks vs promotions that require a source; no pre-filled sale dates.
- Backup format and import safety; images are user-supplied links only; Edge used for local e2e.

## Dependencies added (exact pins, licenses from the npm registry)

react-router 8.5.2 (MIT), zod 4.6.7 (MIT), lucide-react 1.76.0 (ISC), @fontsource-variable/newsreader 5.3.0 (OFL-1.1), @fontsource-variable/instrument-sans 5.3.0 (OFL-1.1), @vitest/coverage-v8 5.1.1 (MIT), @playwright/test 1.65.1 (Apache-2.0), @axe-core/playwright 4.14.0 (MPL-2.0). Nothing else was added; `@testing-library/user-event` was not on the list so tests use `fireEvent`. Nothing needs owner approval.

## Unverified

- **Real mobile Safari and real notch/home-indicator insets: untested.**
- Visuals were checked in desktop Edge at 390x844 and 1280x800, but not every page in all four combinations: Shell (all four); Lists detail (390 light, 1280 light and dark); Product detail (390 light and dark); Home (390 light, 1280 dark); Calendar (390 light); Purchases (1280 dark). Settings, the forms, and the empty and error states were covered by axe and component tests but not looked at in screenshots. The QA data for screenshots was injected into localStorage.
- Tabular numerals in Instrument Sans looked aligned but were not measured.
- Safari/iOS date-input and file-picker behavior is unknown.
- The BUY NOW "settle" animation was not watched in motion.

## Blockers

None. Mistakes worth knowing: early on I re-ran the same failing e2e command three times in a loop before diagnosing it (no lasting effect), and a test caught duplicate checkbox ids when a task rendered twice (fixed with `useId` and de-duplicated calendar lists).

## First three things to review

1. `docs/DECISIONS.md` provisional entries, especially the recommendation rules and the data model; changing the model later is cheaper now than after real data exists.
2. Open the app on an iPhone (and Safari desktop): layout, safe areas, date and file inputs, the tab bar.
3. The design itself (`docs/DESIGN.md`, Home, product page) and the seed data fidelity (UGG, Aritzia, SKIMS, KAYALI, Revice items, backpack as a $100 purchase with no date).

Also: update `CLAUDE.md` (Phase line and Repository Layout are stale; this session did not edit it), then decide whether to merge, set up Vercel, and tag.

## Setting up a new device

`gh auth login`, clone, `git checkout feat/mvp-build`, `npm ci`, `npm run dev -- --port 5173 --strictPort`. For e2e locally install Edge or change `channel` in `playwright.config.ts`. Approve the project `playwright` MCP server in Claude Code.

## Gotchas

- File names that differ only by case (`ProductForm.tsx` vs `productForm.ts`) break the TypeScript build on Windows; logic modules are named `formParsing.ts` and `backup.ts` for that reason.
- `src/features/.gitkeep` is still there (not removed, since it was not created in this run).
- Seed data is written on first run only; to see it again clear the `snag:data` key.
