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

## 2026-11-19 — Recommendation rules (provisional, owner review)

- **Decision:** BUY_NOW when the latest observed price is at or below the buy target. CONSIDER above target up to the consider price (default target + 15%, rounded half up to the cent; overridable per product via `considerCents`; the global margin lives in settings as `considerMarginPercent`). WAIT above that. UNKNOWN when there is no observed price, or a price but no target. Out-of-stock items are never BUY_NOW (at or below target they become WAIT with a restock reason; availability "unknown" may still be BUY_NOW but the reason asks to confirm stock). Purchased and skipped products get no recommendation (`null`). Every result carries a human-readable reason that cites the observed price and its date. The latest observation is chosen by observation date, then recorded time, then insertion order.
- **Alternatives:** use the lowest observed price; treat out-of-stock as CONSIDER; stale-price expiry.
- **Reason:** Simple, explainable rules; the 15% margin is the specified default, not a retailer fact. Staleness is not modelled yet because it would need a clock input and an owner-chosen window.

## 2026-11-19 — Budget, tax, and shipping (provisional, owner review)

- **Decision:** The budget amount is optional (`settings.budgetCents`, `null` by default) and never invented; the UI must handle "not set". Tax, shipping, and discount are optional integer-cent fields on purchase records (`null` = not entered), never estimated. Purchase total = item - discount + tax + shipping. "Remaining estimate", "target total", and potential savings exclude tax and shipping. Totals return the cents plus a count of unpriced items so callers can say what was excluded.
- **Alternatives:** a default budget; estimated tax by region.
- **Reason:** Rule: never invent business values.

## 2026-11-19 — Initial data model (provisional, owner review)

- **Decision:** Entities (`src/domain/schema.ts`, zod schemas with inferred types): lists, products, price observations, purchases, tasks, settings. IDs are strings prefixed by kind (`product_<token>`). Reference (`referenceCents`), observed (`PriceObservation.observedCents`, dated, append-only), target (`targetCents`), and actual (`Purchase` amounts) are separate fields. A purchased product has exactly one purchase record; entering or leaving `purchased` goes only through `recordPurchase` / `undoPurchase`. A purchase date may be `null` (unknown), used by the seeded backpack because no date was provided. Tasks of kind `promotion` require a source note; everything else is the user's own scheduled check. Schema version 1 for all stored keys; whole-dataset validation includes unique ids and reference integrity.
- **Alternatives:** TypeScript interfaces plus hand-written validators; a single mutable "price" field per product.
- **Reason:** One definition drives types and runtime validation (needed for import); history must never be overwritten.

## 2026-11-19 — Dependencies added (owner pre-approved list)

- **Decision:** Exact-pinned: react-router 8.5.2 (MIT), zod 4.6.7 (MIT), lucide-react 1.76.0 (ISC), @fontsource-variable/newsreader 5.3.0 and @fontsource-variable/instrument-sans 5.3.0 (OFL-1.1), @vitest/coverage-v8 5.1.1 (MIT), @playwright/test 1.65.1 (Apache-2.0), @axe-core/playwright 4.14.0 (MPL-2.0). Licenses read from the npm registry.
- **Alternatives:** none; list given by the owner.
- **Reason:** Routing, runtime validation, icons, self-hosted fonts, coverage, e2e, and accessibility testing. `@testing-library/user-event` was not on the list and is not used (tests use `fireEvent`).

## 2026-11-19 — Playwright locally uses Edge (provisional)

- **Decision:** `playwright.config.ts` sets `channel: 'msedge'` outside CI so no browser download is needed; CI installs Playwright Chromium. Real mobile Safari (WebKit) is not tested.
- **Reason:** Avoids installing browsers outside the repo during an unattended run.

## 2026-11-19 — Single `data` document, mutations as pure functions (provisional, owner review)

- **Decision:** All user data is one validated `SnagData` document under the storage key `data` (schema version 1), written atomically. Every change is a pure `Mutation` (`src/data/mutations.ts`) applied by `DataProvider.commit`, which validates the whole dataset (including referential integrity), persists, and only then updates the screen. Writes are serialized. On first run with no stored data the Christmas 2026 seed is written. Unreadable stored data is never overwritten automatically: the user sees what failed, can retry, and may replace it only after confirming.
- **Alternatives:** one storage key per collection (risk of partial writes); a store library.
- **Reason:** Small dataset, atomic consistency, and the same validation used for import. Repositories are thin because the storage layer already abstracts the backend.

## 2026-11-19 — Product images are user-supplied links only (provisional)

- **Decision:** A product may have an `imageUrl` the user typed; the browser loads it with `referrerPolicy="no-referrer"` and a monogram tile is shown if there is none or it fails. Snag never fetches or scrapes retailer images, and the seed has none.
- **Reason:** Hard limit on scraping and retailer network access.

## 2026-11-19 — Calendar separates your checks from confirmed promotions (provisional, owner review)

- **Decision:** Tasks are either your own (price check, time to buy, reminder; labelled "My check") or a retailer promotion, which can only be saved with a source note and is labelled "Confirmed promotion" with that source shown. The calendar legend states that Snag does not know retailer sale dates. No dates are pre-filled, and Black Friday or other dates are never guessed. Attention items on Home: Buy now, return windows closing within 14 days, items missing a target, items with no price. "Today" lists open tasks due today or overdue.
- **Alternatives:** pre-seeded holiday sale dates; one undifferentiated task list.
- **Reason:** Hard rule: never present guessed sale dates as official.

## 2026-11-19 — Backup file format and import safety (provisional, owner review)

- **Decision:** Export writes `{ app: "snag", schemaVersion, exportedAt, data }` as JSON (`snag-backup-YYYY-MM-DD.json`). Import reads the chosen file, rejects anything over 5,000,000 characters, parses JSON in a try/catch, validates the envelope and then the whole dataset with the same zod schemas and integrity checks used for storage, and only after a confirmation step ("replaces everything currently on this device", with counts for both sides) writes it. Any failure shows a plain-language reason and leaves current data untouched. Only the current schema version is importable until a migration exists; newer versions get an "update Snag" message. The theme preference is a device setting and is not part of the backup.
- **Alternatives:** merge on import; silently accept partial data.
- **Reason:** Untrusted input must never partially corrupt state.

## 2026-11-20 — Multi-tab safety: functional commits plus reload on change

- **Decision:** `DataProvider.commit` no longer writes from its in-memory snapshot. Inside the serialized queue it reads the stored document, applies the mutation to that fresh value, validates, and writes. The provider reloads stored data on a `storage` event for the `snag:data` key (or a cleared storage area), on `focus`, and when the page becomes visible; reloads go through the same queue and are skipped when nothing changed. Residual risk: a write from another tab can land between our read and our write (localStorage has no compare-and-swap); that window is a few microtasks. If stored data is missing or unreadable at commit time the change is refused with a message instead of resurrecting the old snapshot.
- **Alternatives:** Web Locks API around read-modify-write (not testable in jsdom, adds a feature-detect branch); a per-record storage layout (larger data-model change); a version counter with retry (more code for the same practical protection).
- **Reason:** Smallest change that stops silent lost updates between a home-screen app and a Safari tab. Tested with two providers on one shared adapter (`src/data/multiTab.test.tsx`).

## 2026-11-20 — Load errors: no reset for newer data; backup before any reset

- **Decision:** The load-error screen never offers "Start over" for `unsupported-version` (data written by a newer Snag) or `unavailable`. For the remaining unreadable cases, replacing the data first copies the raw stored string to `snag:data.backup`; if that copy fails nothing is replaced. The confirmation copy says where the copy is kept. The backup key is not read or restored by the app; it exists so the data can be recovered by hand.
- **Reason:** A reset must never destroy data that is only unreadable to this version of the app.
