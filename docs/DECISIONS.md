# Decisions — Snag

Lightweight ADR log. Newest at the bottom. Format: date, decision, alternatives, reason.

## 2026-11-18 — Core stack

- **Decision:** React + strict TypeScript + Vite + Tailwind; Vitest, React Testing Library, Playwright; ESLint, Prettier; npm; GitHub Actions; Vercel.
- **Alternatives:** none formally evaluated; specified by the product owner.
- **Reason:** Familiar, mainstream, low-infrastructure stack suited to a mobile-first web app.

## 2026-11-18 — localStorage persistence behind a typed abstraction; no backend for MVP

- **Decision:** Persist in browser localStorage via a typed data-access layer. Plan a Supabase migration when cross-device sync is required.
- **Alternatives:** Supabase from day one; IndexedDB.
- **Reason:** Avoids infrastructure and accounts during MVP; the abstraction keeps migration cheap.

## 2026-11-18 — Integer cents for money

- **Decision:** All monetary values are integer cents.
- **Alternatives:** floating-point dollars; decimal library.
- **Reason:** Avoids floating-point rounding errors without adding a dependency.

## 2026-11-18 — Git workflow

- **Decision:** `main` plus `feat/*`, `fix/*`, `docs/*`, `refactor/*` branches; Conventional Commits; no commits, pushes, or merges without explicit user approval; PRs preferred for substantial features; milestone-based development with tags at MVP.
- **Reason:** Personal project where the owner reviews before integration.

## 2026-11-18 — Foundation version choices

- **Decision:** Exact-pinned versions: React 19.3.1, Vite 8.3.8, Tailwind 4.3.5 (`@tailwindcss/vite`), Vitest 5.1.1, ESLint 10.15.0, Prettier 3.10.1, **TypeScript 6.0.3**, **jsdom 29.1.1**. Node >=22.13.
- **Alternatives:** TypeScript 7.0.2 (latest) and jsdom 31.0.1 (latest).
- **Reason:** typescript-eslint 8.73 supports TypeScript `<6.1.0` only, so TS 7 would break linting. jsdom 30+ needs Node >=22.22.2 and the dev machine has 22.16.0. Revisit both when typescript-eslint adds TS 7 support and Node is upgraded.

## 2026-11-18 — Prettier does not format docs or CLAUDE.md

- **Decision:** `docs/` and `CLAUDE.md` are in `.prettierignore`; `.claude/` and the lockfile too.
- **Alternatives:** reformat the docs to Prettier style.
- **Reason:** Keeps hand-maintained docs (tables) and the vendored skill unchanged; `format:check` still covers all code, config, and README.

## 2026-11-18 — Promise-based storage interface with explicit Result types

- **Decision:** `StorageAdapter` methods return `Promise<Result<...>>`; expected failures (corrupt JSON, failed validation, unsupported version, migration failure, quota exceeded, storage unavailable) are returned as typed error values, not thrown. Data is wrapped in a `{ schemaVersion, data }` envelope under `snag:`-prefixed keys, with stepwise migrations and a caller-supplied validator on every read.
- **Alternatives:** synchronous API matching `localStorage`; throwing typed exceptions; a result/option library.
- **Reason:** Promises let a remote backend (Supabase) replace localStorage without changing callers. Result values force callers to handle failure, which matters because localStorage can be unavailable (Safari private mode) or full. A tiny local `Result` type avoids a new dependency.
