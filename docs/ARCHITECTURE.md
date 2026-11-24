# Architecture — Snag

_Last updated: 2026-11-20. Describes the code on `main`._

## Stack

React 19 + strict TypeScript + Vite + Tailwind CSS 4; React Router (`react-router`); zod for runtime validation; lucide-react icons; self-hosted variable fonts (Newsreader, Instrument Sans via `@fontsource-variable`). Tests: Vitest + React Testing Library (unit and component), Playwright with `@axe-core/playwright` (e2e and accessibility). Tooling: ESLint, Prettier, npm. CI: GitHub Actions (`check` job and `e2e` job). Hosting: Vercel (`vercel.json`: SPA rewrite). One small server-side piece: the `/api/link-preview` function (below). No database.

## Principles

- **Feature-based organization.** Pages and components live in `src/features/<feature>`; business rules live in plain TypeScript with no React.
- **Centralized pricing and budgeting layer.** `src/domain` is the only place totals, savings, thresholds, and recommendations are computed.
- **Integer cents** for all money. Text is parsed to cents and cents are formatted only at the display edge (`src/domain/money.ts`, `shared/ui/Money`).
- **Four distinct price concepts:** reference price (`Product.referenceCents`), observed price (`PriceObservation`, dated, append-only), projected sale target (`Product.targetCents`), actual purchase total (`Purchase` amounts, see `purchaseTotalCents`).
- **Validate untrusted data at every boundary.** Stored data and imports pass through the same zod schemas and integrity checks (`parseSnagData`).
- **Errors are values.** Storage and domain operations return `Result` values; the UI shows what happened and what to do.
- **Never invent business values.** Budget, tax, shipping, purchase dates, and sale dates are optional and stay unset until the user enters them.

## Layout

```
src/
  app/        main.tsx, App (routes), Shell (sidebar and tab bar), StorageContext, appStore, index.css (design tokens)
  domain/     money, ids, dates, schema (zod + types + integrity), pricing, recommendation, budget, productState, seed
  data/       mutations (pure), DataProvider (load, seed, commit, errors)
  features/   dashboard, lists, products, calendar, purchases, settings
  shared/     storage (adapter + versioned store), ui (Button, Field, Money, ...), test (factories, renderApp)
e2e/          smoke, a11y (axe), critical-flow, keyboard (focus and keyboard-only flows), layout (overflow and tap targets), calendar
```

## Domain model (`src/domain/schema.ts`)

Schemas are the source of truth; TypeScript types are inferred from them.

- `ShoppingList { id, name, occasion?, createdAt }`
- `Product { id, listId, name, color?, size?, retailer?, url?, imageUrl?, referenceCents|null, targetCents|null, considerCents|null, availability, status (wanted | purchased | skipped), notes?, createdAt, updatedAt }`
- `PriceObservation { id, productId, observedCents, observedOn, retailer?, note?, recordedAt }` (append-only)
- `Purchase { id, productId, purchasedOn|null, paidCents (price paid after any discount, before tax and shipping), taxCents|null, shippingCents|null, returnDeadline|null, retailer?, note?, recordedAt }`
- `Task { id, title, kind (price-check | purchase | promotion | custom), dueOn|null, productId|null, done, completedAt|null, sourceNote|null, createdAt }`; promotions require a source note.
- `Settings { budgetCents|null, considerMarginPercent, suggestionDiscountPercent }` (the last is a whole number 1 to 90, default 20)
- `SnagData` bundles all of the above. `parseSnagData` also checks unique ids, resolvable references, and that a purchased product has exactly one purchase.
- IDs are `<kind>_<token>` strings (`newId`); the seed uses fixed, readable ids.

## Rules in code

- **Recommendation** (`recommendation.ts`): BUY_NOW at or below target (and not out of stock); CONSIDER up to `considerCeilingCents` (override, else target plus margin %, never below target); WAIT above that or when out of stock; UNKNOWN with no observed price or no target; `null` for purchased or skipped. Always returns a reason that cites the latest observation (chosen by date, then recorded time, then insertion order).
- **Target suggestion** (`pricing.ts`, `suggestTarget`): reference price minus `suggestionDiscountPercent`, rounded half up to a cent like the consider ceiling, at least 1 cent. With 3 or more observations it also reports the lowest price seen and its date, as information only (it never changes the suggestion). No reference price means no suggestion, with a reason. It is only a suggestion: the UI (`SuggestedTarget`) never applies it by itself.
- **Purchase savings** (`pricing.ts`, `signedSavingsCents`): reference price minus price paid; negative when you paid more; `null` without a usable reference (missing or $0). The saving is never stored: it is calculated from the product's current reference price, so editing a reference price later changes past savings (see DECISIONS).
- **Automatic budget** (`budget.ts`): with no budget set (`settings.budgetCents === null`), `budgetCents` is the full reference price of every non-skipped item (`referenceTotal`), `budgetIsAutomatic` is true and `automaticBudgetUnpricedCount` counts the items left out. It is derived on every call and never stored; a budget the owner set (including $0) always wins. The budget is global, not per list.
- **Per list** (`budgetForList`): filters products and purchases by list and calls `summarizeBudget`; there is no second implementation of the math.
- **Where things live:** Home has no purchase information. Purchases holds the budget, room left, Spent, Saved, the to-go table, Returns closing soon (`returnsClosingSoon`, 14 days) and the purchase records. A list's page shows that list's Spent and Saved and its purchased cards (what was paid, via `describePurchasedSaving`).
- **Budget** (`budget.ts`): `summarizeBudget` returns spent (price paid + tax + shipping, as entered), saved (`savedCents`: reference minus price paid summed over purchases with a reference price, item prices only, negative for a net overspend, with `savedNotCountedCount`), `toGo` (below), budget remaining (confirmed: budget minus spent) and budget after plan (an estimate: minus `toGo.toGoCents`), plus reference/remaining/target totals as `Tally { cents, unpricedCount }`.
- **To go** (`ToGo` in `budget.ts`): over unpurchased wanted items, `fullPriceCents` (sum of reference prices) minus `plannedSavingsCents` (sum of reference minus target where the target is below the reference) equals `toGoCents`. Items with no target count at full price (`noTargetCount`); items with no reference price are left out (`noReferenceCount`). `features/purchases/SpendingSummary.tsx` (`WhereYouStand`) renders spent, saved, a labelled table of these three rows and the budget; Home and Purchases both use it.
- **State transitions** (`productState.ts`): wanted <-> skipped via `transitionProduct`; entering or leaving purchased only via `recordPurchase` / `undoPurchase`.

## Data flow and persistence

- `src/shared/storage`: `StorageAdapter` (Promise-based string get/set/remove; localStorage and in-memory adapters) and `createVersionedStore` (keys namespaced `snag:<key>`, `{ schemaVersion, data }` envelope, stepwise migrations, caller-supplied validator on every read, `Result` errors: `unavailable`, `quota-exceeded`, `corrupt-json`, `invalid-envelope`, `validation-failed`, `unsupported-version`, `migration-failed`, `serialization-failed`).
- `app/appStore.ts`: schema version 4 for everything. Migrations: 1 to 2 backfills seed product links; 2 to 3 adds `settings.suggestionDiscountPercent` (default 20); 3 to 4 replaces a purchase's item price and discount with the price paid (`itemCents - discountCents`, so the total paid is unchanged). Backup import runs the same steps.
- Keys: `data` (the whole `SnagData` document) and `theme` (device preference, mirrored by the inline script in `index.html` to avoid a flash).
- `data/mutations.ts`: every change is a pure `Mutation` (data in, data and value out, or an error string). Each result is re-validated as a whole.
- `data/DataProvider.tsx`: loads and validates on start; first run writes the Christmas 2026 seed; applies mutations one at a time, saves, and only then updates the screen; shows loading, error (retry, guarded reset), and save-failure states. Unreadable data is never overwritten automatically.
- Two tabs: the provider listens for `storage`, focus and visibility changes and reloads, and each commit is applied to freshly read data, so changes do not overwrite each other. A write from another tab can still land between a commit's read and write (localStorage has no compare-and-swap). Cross-device sync is the optional Supabase layer below.

## Server-side piece: `/api/link-preview` (the only one)

- **What:** a Vercel Node function, `api/link-preview.ts` (Web-standard `GET`), with its logic in `api/_lib/linkPreview.ts` (the `_` keeps it from becoming a route). `GET /api/link-preview?url=<product page>` returns only JSON, `{ imageUrl: string | null, reason?: string }`: the page's `og:image` (falling back to `twitter:image`), as an absolute http(s) address. It never proxies or stores image bytes. Hits are cached for a day, misses for five minutes.
- **Why:** to find a product's picture from the retailer link the owner already saved, without scraping or asking for an upload. The image address is saved in the product's existing `imageUrl` field.
- **Safety (SSRF; the endpoint is public):** https only; no credentials, custom ports, IP-literal or local-looking hosts; the hostname is resolved and every address must be public (loopback, private, link-local, cloud-metadata, CGNAT, multicast, documentation, and IPv4-mapped, NAT64 and 6to4 forms of those are refused); the validated address is pinned for the connection (no DNS rebinding); each redirect is re-validated, at most 3; 5 second overall budget; at most about 512 KB of HTML, only `text/html`; no cookies; no compression; an honest `User-Agent` (`SnagLinkPreview/1.0 (personal app)`); a block (401, 403, 429, 503), a captcha page or a timeout returns `imageUrl: null` with a reason and is never retried or worked around. `LINK_PREVIEW_ALLOWED_HOSTS` (optional, in `.env.example`) restricts the hosts.
- **Client:** `features/products/linkPreview.ts` (`requestPreview`, and a queue that runs two requests at a time and asks once per item and link per session), `useAutoImages` (items shown with a link and no image), `useSaveFoundImages` (mounted in the shell, saves via `setImageIfEmpty`, which never overwrites an image and ignores a changed link), and a "Find image" button on the item form. Everything fails quietly: the local dev server answers `/api/...` with the app's own page, which is treated as "not available". Use `vercel dev` to run the function locally.
- **Routing:** `vercel.json` rewrites every path except `/api/...` to the app.
- **Deploy check:** after each deploy open `/api/link-preview?url=https://example.com` on the live site; expected JSON with `imageUrl: null`. Relative imports inside `api/` need a `.js` extension (the package is `"type": "module"`; Node's ES module loader does not add one). `api/_lib/runtime.test.ts` compiles `api/` to a temporary folder and runs it in a real Node process to catch this.

## Cloud sync (optional, local-first)

`src/sync/`. With no `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` the app is local-only and none of this runs (the library is not even loaded). The local store stays the source of truth for the screen; a sync engine reconciles it with Supabase afterwards.

- `rows.ts` maps records to database rows and validates everything read back with the domain schemas. `plan.ts` is the pure planner (per-record comparison against the last-synced fingerprints, last write wins, append-only history merged by id, no orphaned children). `cloud.ts` is the `CloudRepository` interface with the Supabase implementation and an in-memory test double. `meta.ts` keeps the per-account sync notes under their own storage key. `engine.ts` runs sync, the first sign-in choices, retries and status; local changes enter only through `commit`, the same serialized path as every edit. `auth.ts` is email-link sign-in. `SyncProvider`, `SyncBadge`, `SyncSection` and `SetupPanel` are the UI. `supabaseClient.ts` reads the settings and loads the library lazily.
- Security: the browser holds only the publishable key; every table has RLS enabled and forced with owner-only policies (`supabase/migrations`); a test scans `src/`, `index.html` and the built bundle for a secret key. Mapping: `docs/SUPABASE_MAPPING.md`. Setup: `docs/SUPABASE_SETUP.md`. Decisions and limits: DECISIONS.md.
- The status line says "Up to date" only when the last sync finished and nothing is waiting; offline and errors keep edits pending and say so.

## Server-side piece: `/api/check-price`

User-triggered only (a button, never a schedule). `api/_lib/priceParsers.ts` is pure (HTML in; cents, availability, variant label or a typed failure out) with pluggable strategies, tested against small fixtures in `api/_lib/fixtures/`. `api/_lib/priceCheck.ts` does the one fetch, reusing the link preview's SSRF boundary (`linkPreview.ts`: https only, public addresses only, pinned DNS, redirects revalidated) and adding robots.txt (`robots.ts`), an honest User-Agent, size and time caps, and a typed "blocked" outcome with no retry. `api/check-price.ts` adds an in-memory per-caller rate limit (best effort on serverless; see DECISIONS). The browser (`src/features/products/priceCheck*.ts`) validates the answer, and `recordPriceCheck` appends a price observation (`source: 'auto'`, a confidence label, the page checked) and a line to the check log (`priceChecks`). Variant honesty: "matched" only when the linked `?variant=` id appears on exactly one JSON-LD offer. The recommendation uses automatic prices like any other, keeps the last good price when the newest check failed (stale), and says when it rests on an unconfirmed variant.

## UI

- Tokens (colors, type scale, radii, layout sizes) are defined once in `src/app/index.css`; colors are CSS variables switched by `<html data-theme>`, so components do not need `dark:` variants. See `docs/DESIGN.md`.
- Routes: `/` (Home: today's tasks, shopping attention, agenda and calendar; `?date=YYYY-MM-DD` selects a day), `/lists`, `/lists/:listId`, `/lists/:listId/products/new`, `/lists/:listId/products/:productId[/edit]`, `/purchases`, `/settings`. `/calendar` redirects to `/` and keeps its query string.
- Navigation: Home, Lists, Purchases, Settings (the Calendar tab was merged into Home).
- Bottom tab bar under 1024px, sidebar from 1024px, safe-area aware.
- Status chips are always icon plus label. The price chart is plain SVG (`PriceChart`, geometry in `chartGeometry.ts`) with a dated table alongside.

## Import and export

`features/settings/backup.ts`: `{ app: "snag", schemaVersion, exportedAt, data }`; import checks size, JSON, envelope, version, then `parseSnagData`; the UI asks for confirmation before replacing data.

## Testing

Unit and component tests are colocated (`*.test.ts(x)`); `shared/test/renderApp` renders the whole app over an in-memory store. Domain coverage is enforced at 80% (`npm run test:coverage`). Playwright specs in `e2e/` run on desktop and mobile (Pixel 7) profiles. Tests run with `TZ=America/Los_Angeles` (`vite.config.ts`) so date logic is exercised across daylight-saving changes. Focus rule: when a control is replaced by another (suggestion, two-step confirm, add task), focus moves to the replacement; `e2e/keyboard.spec.ts` guards it.
