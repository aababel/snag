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
