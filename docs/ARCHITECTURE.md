# Architecture — Snag

_Last updated: 2026-11-18. Principles only; no code exists yet. Update as structure is built._

## Stack

React + TypeScript (strict) + Vite + Tailwind CSS; React Router when routing is needed. Tests: Vitest, React Testing Library, Playwright. Tooling: ESLint, Prettier, npm. CI: GitHub Actions. Hosting: Vercel. No backend or database in the MVP.

## Principles

- **Feature-based organization** where practical. Domains: dashboard, shopping lists, products, pricing and recommendations, calendar and shopping tasks, purchases and budgets, settings and preferences.
- **Logic separate from UI.** Business rules live in plain TypeScript modules; components render and dispatch.
- **Centralized pricing and budgeting layer** — the only place totals, savings, thresholds, and recommendations are computed.
- **Integer cents** for all money. Format only at the display edge.
- **Strong types and stable unique IDs** for every persisted entity.
- **Price history is append-only.** Distinguish reference price, observed price (with observation date), projected sale target, and actual purchase total (including tax and shipping).
- **Persistence behind a typed data-access abstraction** (localStorage for MVP) so storage can be swapped for Supabase later without touching feature code. Include a schema version to support migrations.
- **Runtime validation of imported JSON** at the boundary; reject or report invalid data explicitly, never partially corrupt state.
- Recommendations (BUY NOW / CONSIDER / WAIT / UNKNOWN) are derived from configurable thresholds and observed data; UNKNOWN when there is insufficient data.

## Planned Structure

```
src/
  app/        entry point, App shell, global CSS
  features/   one folder per domain (empty until M2/M3)
  shared/     cross-feature utilities; shared/test/setup.ts for tests
```

Tests are colocated with source (`*.test.tsx`). Routing, storage, and Playwright are not added yet.
