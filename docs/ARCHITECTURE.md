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

## Storage (`src/shared/storage/`)

Plumbing only; no domain models yet.

- `StorageAdapter`: Promise-based raw string get/set/remove returning `Result` values. Adapters: `createLocalStorageAdapter` (browser) and `createMemoryAdapter` (tests, with injectable failures). A Supabase adapter can implement the same interface later.
- `createVersionedStore({ adapter, schemaVersion, migrations })`: keys are namespaced `snag:<key>`; values are stored as `{ schemaVersion, data }`.
- Reads take a caller-supplied `Validator<T>` and run it after migrations; stored data is never trusted. Reads never write; a migrated value is persisted only when the caller calls `write`.
- Migrations map "from version N" to a function yielding N + 1 and are applied stepwise. Newer versions, or older ones with no migration path, return `unsupported-version`.
- Expected failures are returned as `Result` errors, never thrown: `unavailable`, `quota-exceeded`, `corrupt-json`, `invalid-envelope`, `validation-failed`, `unsupported-version`, `migration-failed`, `serialization-failed`.
- Not yet handled: concurrent writes from multiple tabs (no `storage` event handling), and the data-model-level migration of real entities.

## Planned Structure

```
src/
  app/        entry point, App shell, global CSS
  features/   one folder per domain (empty until M2/M3)
  shared/     cross-feature utilities; shared/test/setup.ts for tests
```

Tests are colocated with source (`*.test.tsx`). Routing and Playwright are not added yet.
