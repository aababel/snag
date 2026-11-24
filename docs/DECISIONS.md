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

## 2026-11-20 — Import plausibility rules live in the importer, not the storage schema

- **Decision:** `parseImport(text, today)` applies extra checks after the schema and integrity checks (`implausibleReason` in `src/features/settings/backup.ts`): no price or purchase dated after tomorrow (one day of slack for a backup made in a time zone ahead of this one); no observed price of $0; a return deadline not before its purchase date; a discount not larger than the item price (the schema already enforces this; a discount on a $0 item is therefore rejected); `done` must agree with `completedAt` being set; a task cannot be completed before it was created; image links must be `https://`. Product forms apply the same $0 and https rules to new input; `createObservation` also rejects $0.
- **Deviation from the request, owner review:** "task completedAt before the task date" was implemented as "before the task's `createdAt`". Finishing a task before its due date is normal, so rejecting it would reject honest backups.
- **Alternatives:** put the rules in the zod schema. Rejected because they depend on today's date or tighten what earlier builds allowed, and a schema failure on stored data makes the whole app unreadable (see the load-error decision above).
- **Consequence:** a backup exported from an earlier build that contains a $0 observation or a non-https image will not import until that record is fixed; saved data in the browser still loads.

## 2026-11-20 — Old prices keep their category but carry a recheck note

- **Decision:** `recommend(product, observations, settings, today)` takes the local date. When the latest observation is more than 7 days old (`STALE_PRICE_DAYS`) the reason gets "That price is N days old, so recheck it before you act." The status is unchanged. A CONSIDER for an out-of-stock item says it is out of stock.
- **Alternatives:** downgrade stale BUY NOW to UNKNOWN; expire observations. Both change the verdict on data the user entered; a visible note does not.
- **Reason:** Stops a months-old price from reading as a current instruction without silently overriding the user's data. The 7-day threshold is provisional (owner review); it is the open question "should stale observations expire" answered conservatively.

## 2026-11-20 — Budget and savings figures name their basis

- **Decision:** `BudgetSummary.excludedFromPlanCount` counts wanted items with no target; `BudgetStatus` (shown on Home and Purchases) says how many are not counted in "left after plan". `savingsUncomparedCount` counts wanted items with a target but no reference; Home says they are left out of the "under the reference prices" comparison. Home states that spent includes entered tax and shipping and that targets are before tax and shipping.
- **Reason:** Every number is a sum over a subset; the subset is now stated beside the number.

## 2026-11-20 — "Today" is a shared, self-refreshing hook

- **Decision:** `useToday()` (`src/shared/hooks/useToday.ts`) returns the local `YYYY-MM-DD`, rechecks every 30 seconds and on window focus and page visibility, and is used by Home, Calendar, the list and product pages, and the price and purchase forms. Pure logic still receives `today` as an argument.
- **Reason:** A page left open overnight or resumed on a phone must not keep yesterday as "today". Timers pause in background tabs, hence the events.

## 2026-11-20 — A promotion is "confirmed" only with a link or a real source note

- **Decision:** A promotion task is shown as confirmed (and counted as a promotion on the calendar) only if its source note contains an `http(s)://` link, or is at least 10 characters and at least two words ("Retailer email"). Other promotions are shown as "Promotion, source not verified" and counted as your own checks. The task form rejects a note that does not meet the rule. Snag cannot verify the claim; the rule only filters throwaway notes like "yes".
- **Reason:** "Confirmed" should not come from a one-word placeholder. Existing stored tasks are not rejected; they are relabelled.

## 2026-11-20 — Purchased items cannot be deleted; undo shows what is lost

- **Decision:** `deleteProduct` refuses a purchased product ("Undo the purchase first"). The undo confirmation says tax, shipping, discount and return details are discarded. Deleting a list that contains a purchased item is refused too (see the next entry).
- **Reason:** Deleting must not silently change "spent".

## 2026-11-20 — Backup download timing

- **Decision:** The export link is attached to the document before the click and the object URL is revoked 30 seconds later, so Safari and Firefox can start the download.

## 2026-11-20 — Lists with purchased items cannot be deleted (block, not confirm)

- **Decision:** `deleteList` refuses when any item in the list is purchased, with a message naming those items and saying to undo each purchase first. The list page shows the message instead of the usual confirmation. This matches the existing rule for deleting a single purchased item. The seeded Christmas 2026 list (which holds the backpack purchase) therefore cannot be deleted until that purchase is undone.
- **Alternatives:** a confirmation naming the purchases and the change to the spent total. It is more code and wording, and it still lets a one-tap-and-confirm erase money records.
- **Reason:** Simpler, and consistent: purchase records are only removed by an explicit undo. Also removed the unused `setBudget` and `setConsiderMargin` mutations (superseded by `setSettings`; only their own tests referenced them).

## 2026-11-19 — Retailer links: schema 2 and a seed-link backfill

- **Decision:** Persisted data moves to schema version 2. The 1 to 2 migration (`backfillSeedLinks`, `src/domain/migrations.ts`) fills `url` on saved products that match a seed product by id and have an empty or missing link, from `SEED_PRODUCT_LINKS` in `src/domain/seed.ts`. A non-empty link is never overwritten, non-seed products are untouched, and the backpack has no link. Reads still do not write: the migrated data is saved with the next change. Backup import now applies the same migrations to an older backup instead of rejecting it, so schema 1 backups still import.
- **Alternatives:** a one-off write on app start (breaks "reads never write"); applying the seed only to fresh installs (existing data would never get the links).
- **Reason:** The seed only applies to fresh installs, so the owner's already-saved data would otherwise stay without links. The version bump is what the versioned store already provides for this.
- **Display:** Links render only for http(s) (`safeHttpUrl`); the label is the retailer name, or the site name when no retailer is saved. Without a link the card and detail page show "Add link", which goes to the edit form.

## 2026-11-20 — Revice reference prices corrected (seed only)

- **Decision:** The seed's reference prices for Revice TLC Jeans (Optical White, 26) and Revice Westside Tank (Oakland) are now the regular prices, $88.00 (8800) and $38.00 (3800). They held $68.00 and $34.00, which were sale prices. Owner-entered, 2026-11-20. Seed fixtures that depend on them changed: reference total $703.95, remaining estimate $603.95, potential savings $132.95. No other item, no target, and no schema was touched; there is no migration.
- **Existing saved data in a browser is not changed.** The seed only applies to fresh installs, so a browser that already holds the old values keeps $68.00 and $34.00 until the owner edits those two items in the app.

## 2026-11-20 — Open questions: provisional defaults

- **Decision:** Kept as provisional defaults, still awaiting owner confirmation: CONSIDER stays at target + 15%; the 7-day stale-price note stays a note and never changes a verdict; the Christmas 2026 budget stays unset (no number is invented).
- **Reason:** The owner asked to leave these as they are for now.

## 2026-11-20 — Seed buy targets are unreviewed placeholders

- **Decision:** The seed targets ($145, $68, $54, $120, $55, $29) came with the project setup; the owner did not choose them and their origin is undocumented. They are unchanged and are labeled as placeholders in `docs/PRICE_NOTES.md`, together with the verdicts they produce for the owner's 2026-11-20 observed prices.
- **Reason:** A verdict is only as meaningful as its target.

## 2026-11-20 — Suggested targets: schema 3 and one new setting

- **Decision:** `settings.suggestionDiscountPercent` (whole number 1 to 90, default 20, editable in Settings) is the only data model change. Persisted data moves to schema version 3; the 2 to 3 migration (`addSuggestionDiscountDefault`) adds the default when it is missing and keeps an existing value. Reads still do not write. Backup import applies the same migration to schema 1 and 2 backups, and an out-of-range value is rejected by validation.
- **Suggestion rule:** `suggestTarget` returns reference price minus that percentage, rounded half up to a whole cent (same rule as the consider ceiling), never below 1 cent. No reference price gives no suggestion and says why. With 3 or more observations the lowest seen price and its date are reported as information only.
- **UI rule:** it is labelled "Suggestion", never "expected sale price", and promises no discount. It shows when the target is empty, or after "Suggest a target"; "Use this" is the only way it applies, and a target the owner set is never overridden automatically.
- **Alternatives:** predicting sale prices or using the observed low as the suggestion (rejected: no data to support a prediction, and the owner ruled out predictions); a per-item percentage (more data model than authorised).
- **Reason:** The seed targets are unreviewed placeholders; a visible, explainable starting point is better than a blank field without inventing numbers. The default of 20% is provisional and awaits owner confirmation.

## 2026-11-20 — A purchase stores the price paid, not an item price and a discount (schema 4)

- **Decision:** `Purchase.itemCents` and `Purchase.discountCents` are replaced by `paidCents`, the price paid after any discount and before tax and shipping. Total paid = `paidCents + taxCents + shippingCents`; nothing is subtracted. The form has no discount field and does not pre-fill the price paid (not from a target or an observed price); the reference price is helper text only. Persisted data moves to schema version 4. The 3 to 4 migration (`pricePaidFromItemAndDiscount`) sets `paidCents = itemCents - discountCents`, so every existing purchase keeps exactly the same total paid. Backups of schema 1, 2 and 3 run the same migration on import; exports write schema 4.
- **Why:** the old form asked for the price paid and then subtracted a separate discount from it, so a discounted price entered by the owner was discounted twice.
- **Invalid legacy data:** a discount larger than the item price was never valid, so only a hand-edited file can hold one. It is not clamped in silence: `paidCents` becomes $0.00 and a sentence saying what the file held is appended to the record's note. The record stays valid and is never dropped.
- **Savings limitation:** the saving is calculated from the product's **current** reference price (`signedSavingsCents`: reference minus price paid, negative when you paid more; `null` with no reference or a $0 reference). Editing a reference price later therefore changes the saving shown for purchases already made. No snapshot of the reference price is stored; that was ruled out for now.
- **Editing a purchase:** there is no edit-purchase screen (only record and undo), so there was nothing to change there; see the ROADMAP backlog.

## 2026-11-20 — Spent, saved and "to go" add up (one definition)

- **Checked first:** "to go" on Home was `remainingAtTarget`: the sum of targets of unpurchased wanted items, with items that have no target left out. Planned savings was reference minus target (floored at zero) over the same items. They did not add up on screen: an item with no target was in neither, so full price minus planned savings did not equal the "to go" figure whenever a target was missing or a target sat above its reference.
- **Decision (smallest change):** `toGo` is defined as `fullPriceCents - plannedSavingsCents` over unpurchased wanted items. Items with no target count at their full reference price with no planned savings (and are counted in a note). A target at or above the reference saves nothing and the item counts at full price. Items with no reference price are left out of all three numbers (and counted in a note). The budget estimate `budgetAfterPlanCents` and `excludedFromPlanCount` now use this same figure, so the budget estimate and the "to go" number cannot disagree; `budgetRemainingCents` (budget minus spent) is unchanged and still the confirmed amount, with the after-plan figure still labelled an estimate. The list pages' "to go" lines use the same figure. `remainingAtTarget`, `targetTotal` and `potentialSavingsCents` are unchanged and still available.
- **Saved:** `savedCents` is reference minus price paid summed over purchases whose product has a reference price (item prices only, no tax or shipping). It is signed: a net overspend is shown as "Over reference" with the amount, never as a negative saving. A $0 reference counts as no reference. It uses the product's current reference price (see the schema 4 entry).
- **Reason:** the owner asked for Spent and Saved up front and a subtraction that adds up; an estimate that silently left out untargeted items made "to go" look smaller than the money still needed.

## 2026-11-20 — Automatic budget (derived, global)

- **Decision:** the budget stays one global setting (`settings.budgetCents`, as before; it was never per list). When it is unset, the budget in force is the sum of the reference prices of every non-skipped item, purchased items included (an initial value, not an estimate of anything to come). It is computed inside `summarizeBudget` on each call and is never written to settings, so it follows the list as items change. A budget the owner sets, even $0, always overrides it. Items with no reference price are left out and counted in a note. The rest of the budget math is unchanged: room left = budget minus spent (confirmed money); "after plan" is still an estimate.
- **Honesty:** it is labelled "Budget (automatic)", explains where it comes from, links to the budget field (Settings, `#budget`, focused), and says "Over the automatic budget" rather than "Over budget". The label and helper line disappear once a budget is set. It is never shown as a limit the owner chose.

## 2026-11-20 — Purchase information on the Purchases tab only; Calendar merged into Home

- **Decision:** Home no longer shows Spent, Saved, to go, the budget or return deadlines. Those live on Purchases (return windows as "Returns closing soon" at the top, same 14-day rule). Home keeps today's tasks, buy-now items and items missing a price or target, then the agenda and the calendar. The Calendar tab and `/calendar` page were removed; `/calendar` redirects to `/` and keeps its query string.
- **Selected day parameter:** the old Calendar had no query parameter, so there was nothing to keep working. Home now accepts `?date=YYYY-MM-DD` (real calendar dates only) so a redirected `/calendar?date=...` link lands on that day.
- **Layout:** Today, Needs your attention, the agenda, then the calendar in one column (phone order: agenda before calendar); from 1024px the calendar sits in a right-hand column. The selected day gets its own list only when it is not today (today is already listed first); "Today" always shows open tasks due today or overdue, so they stay visible when another day is selected. Calendar cells run edge to edge on a phone so each of the seven columns is at least 44px wide at 320px, which removes the earlier 320px exception.
- **Assumption:** the list pages keep their own "to go" line (a per-list figure, not purchase history); only Home was cleared of purchase information.
- **Files made obsolete and removed:** `src/features/calendar/CalendarPage.tsx`, `src/features/dashboard/DashboardPage.tsx` (replaced by `CalendarGrid.tsx` and `HomePage.tsx`).

## 2026-11-20 — Per-list Spent and Saved, purchased cards

- **Decision:** `budgetForList(data, listId)` filters products and purchases by list and calls `summarizeBudget`, so a list's Spent and Saved follow exactly the same rules as the app-wide figures. There is no "archived list" concept in the data model, so there was nothing special to compute; lists whose items are all bought or skipped are tested. Purchased items on a list are shown as dashed, quieter cards with the Purchased label and icon, what was paid, the saving line from `signedSavingsCents` and the purchase date, and no target, seen price or recommendation.

## 2026-11-20 — Automatic product images: the first server-side piece (`/api/link-preview`)

- **Decision:** one Vercel function that fetches a product page the owner linked and returns the address of its Open Graph image (`og:image`, else `twitter:image`) as JSON. The client saves that address in the product's existing `imageUrl` field when an item has a link and no image: when the link is added or changed, and once per item and link per session when a list or item is displayed (two requests at a time), plus a "Find image" button on the item form. It never overwrites an image the owner entered, and every failure is quiet (the letter tile stays). No schema change, no new runtime dependency (Node built-ins and Web-standard `Request`/`Response`; `@types/node` was already a dev dependency).
- **Why a server at all:** browsers cannot read another site's HTML (CORS). The owner asked to find pictures automatically rather than paste addresses, and uploading images is a bigger feature (ROADMAP backlog).
- **What it does not do:** it does not fetch, proxy, cache or store the image itself (the browser loads it, with `referrerPolicy="no-referrer"`); it does not scrape in bulk (one page per request, two at a time, once per item and link per session); it does not spoof a browser, retry with other headers or work around a block. Retailers may refuse it; then the owner pastes an address.
- **SSRF mitigations:** https only; no credentials or custom ports; no IP-literal, `localhost`, `.local`, `.internal` hosts; DNS resolved and every address checked as public (IPv4 and IPv6, including mapped, NAT64 and 6to4 forms and the cloud metadata addresses); the validated address is pinned for the connection so a second DNS answer cannot redirect it; every redirect re-validated, at most 3; 5 second budget; about 512 KB read; HTML only; no cookies; identity encoding; optional `LINK_PREVIEW_ALLOWED_HOSTS`.
- **Risk that remains:** the endpoint is public and unauthenticated. Anyone who finds it can use it to make Snag's Vercel function fetch public product pages (a small amount of compute and bandwidth, and requests that appear to come from Vercel with the `SnagLinkPreview` User-Agent). It cannot reach private networks or return anything but an image address, but it is not rate limited. If abuse appears: set `LINK_PREVIEW_ALLOWED_HOSTS` to the stores in use, or add a shared secret or rate limit (ROADMAP). Retailers may block Vercel's addresses or the User-Agent; that is expected and handled by the manual image field.
- **Images are https only:** the app stores https image addresses only (backups reject others), so an `http` image address from a store is treated as "not found" by the client.

## 2026-11-21 — The image finder crashed on load in production (`FUNCTION_INVOCATION_FAILED`)

- **Cause (reproduced):** `package.json` has `"type": "module"`, so Vercel runs the compiled function as an ES module with import specifiers left as written. `api/link-preview.ts` imported `./_lib/linkPreview` with no extension; Node's ES module loader does not add one and threw `ERR_MODULE_NOT_FOUND`, so every request failed with a 500 even though the build succeeded. Reproduced locally by compiling `api/` to JavaScript in a temporary folder and importing it in a real Node process.
- **Fix:** the specifier is now `./_lib/linkPreview.js` (TypeScript with `moduleResolution: bundler` resolves it to the `.ts` file). No other relative import exists under `api/`.
- **Why the tests missed it:** the function was tested through Vite (which resolves extensionless imports) with a fake network, and the Vercel preview was behind Vercel Authentication, so nobody called the deployed function. The lesson: a server-side piece needs a test that runs the *compiled* output in real Node (`api/_lib/runtime.test.ts`, which failed before the fix and passes after, in a throwaway temp folder), and a deploy check on the live site (README and ARCHITECTURE). A protected preview is not evidence that the function works.

## 2026-11-23 — The Aritzia hoodie is the MEGA Fit, already bought; a purchase's price paid may be unknown (schema 5)

- **Context:** the owner changed the hoodie in the live app on a phone (browser storage does not sync): it is the Cozy Sweatfleece MEGA Fit Hoodie (Heather Chrome, Small), already purchased, price paid not given.
- **Decision:** the seed (fresh installs only) now holds the MEGA Fit as `purchased`, with a purchase record whose `paidCents` is `null` and whose date is unknown. The product keeps its stable id. The old Perfect Hoodie link is removed (it pointed at a different product) and no MEGA Fit link is invented; its reference price and target are `null` because the $85.00 / $68 belonged to the other product. `Purchase.paidCents` is now nullable (schema 5; the 4 to 5 migration is the identity, so older builds refuse version 5 data rather than misread a `null`).
- **Budget math:** `purchaseTotalCents` is `null` for an unknown price (no total built from tax alone). Spent, saved and the target total leave such a purchase out; `paidUnknownCount` reports how many, and Spent and Saved say so. It is never counted as "no reference price".
- **Consequences:** the owner's phone is unchanged by this (stored data is not re-seeded); only fresh installs and docs carry the correction. There is no edit-purchase feature, so a price paid is supplied by undoing the purchase and recording it again.

## 2026-11-23 — Product decision: the auto price check is pulled forward

- **Date:** 2026-11-23 (Black Friday is 2026-11-26 and 27, Cyber Monday 2026-11-30).
- **Context:** automatic price checking sat in the roadmap's far backlog ("price scraping"). With Black Friday three days away the owner chose to pull a first, deliberately small version forward, ahead of its original milestone.
- **Decision:** build a user-triggered "Check price" (one product) and "Check all" (a list, one at a time) on top of the existing browser-storage architecture. A Vercel function (`/api/check-price`) fetches one public product page and reads its price and availability; the browser records the result as a new price observation. No Supabase, no scheduled jobs, no notifications, no paid services and no new dependencies in this round.
- **Rationale:** it answers the question the owner will have all weekend ("is this the price I should buy at?") without waiting for accounts or a database, and every piece (parsers, endpoint, data model) is reusable when scheduled checks arrive.
- **Consequences:** Snag now makes outbound requests to retailers on the owner's behalf, so it must be a good citizen (robots.txt, honest User-Agent, one request per tap, no workaround when blocked) and must never overstate what a page proved (variant honesty, no "live" or "verified" labels). Auto prices stay clearly distinct from manual ones. Retailers will block some checks; manual entry stays the fallback and is one tap away. Scheduled checks, alerts and sync remain future work (ROADMAP backlog).

## 2026-11-23 — Auto price check: design decisions (schema 6)

- **Provenance on observations:** `source` (`manual`/`auto`) and `confidence` (`owner-entered`, `auto-variant-not-confirmed`, `auto-variant-matched`), plus the page checked and the page's stock statement for automatic ones. The vocabulary has no "live" or "verified" and the schema rejects them. The 5 to 6 migration marks every saved price owner-entered.
- **Check log instead of failed observations:** failures live in `priceChecks`, not as observations, so `observedCents` stays a real number everywhere (chart, lowest seen, suggestions). "Latest check failed" means the last good price is kept and shown as stale.
- **Variant proof:** only a Shopify-style `?variant=` id found on exactly one JSON-LD offer counts. Everything else, including every meta-tag price, is "not confirmed". Different prices across offers with no match is a failure ("price range"), not a guess. Only US dollars are accepted.
- **Stock:** the page's stock statement is kept on the observation and never copied to the item. Only a matched variant reported out of stock turns a verdict into WAIT; otherwise it is a note.
- **Rate limit (PROPOSED improvement):** the limit (10 per minute per caller) is in function memory, so separate instances count separately. A durable limit needs shared storage (for example Vercel KV or Upstash), not added under the no-new-services rule. Recommendation: add one only if the endpoint is ever abused; until then set `PRICE_CHECK_ALLOWED_HOSTS` in Vercel to the five retailers.
- **Bulk checks:** one item at a time with a 2 second pause, stopping on "rate limited" or "endpoint missing".
- **No new dependencies.**

## 2026-11-23 — Product decision: Supabase pulled forward for cross-device sync

- **Date:** 2026-11-23, three days before Black Friday.
- **Context:** the owner's real data lives only in browser storage on a phone (and some on a desktop), which do not sync. Cross-device sync was a far-future item.
- **Alternatives:** (1) stay on browser storage and move data by hand with Export and Import (no new risk, but the phone and desktop keep drifting apart, which is the problem); (2) Vercel KV or a similar key-value store behind our own API (no per-user security model and no auth, so we would write the access control ourselves); (3) Supabase: Postgres with built-in auth and row level security, a client library, a free tier.
- **Decision:** Supabase, built **local-first and optional**: browser storage stays the working copy and the offline fallback, the app works fully with no Supabase settings, and the cloud is a synced second copy. Sync never deletes or replaces data without a visible choice and a backup download first.
- **Rationale:** row level security gives owner-only data without a server of our own; the single-user app can become multi-user without a rewrite; Postgres constraints repeat the app's rules (no "live" or "verified", append-only history) as a second line of defence.
- **Consequences:** the first server-side data store and the first user accounts; a new dependency; secrets handling (the publishable key is public by design, the secret key is never used by the client); the schema now lives in three places (zod, the row mapping, SQL). Nothing is applied to the real project by this change: the owner applies the migration by hand (`docs/SUPABASE_SETUP.md`). Real-project behaviour is UNVERIFIED until then.

## 2026-11-23 — Dependency: `@supabase/supabase-js` 2.119.2 (exact)

The only dependency added. Needed for auth (email link sessions, token refresh) and the PostgREST client; writing those by hand would be far riskier. Loaded with a dynamic `import()` only when the build has Supabase settings, so a local-only build never runs it (it ships as a separate chunk of about 215 KB). Pinned exactly. The library's own source contains the text of the key prefixes, so the bundle check looks for a key value, not the prefix.

## 2026-11-23 — Sync design (local-first, per-record, nothing silent)

- **Auth:** email one-time link (plus a 6 digit code box), no passwords: there is nothing for Snag to store or leak and no password flow to get wrong. Implicit flow, not PKCE: the link works in whichever browser opens it, which matters on iPhone where Mail opens links outside the installed web app; the code box covers the rest. Session storage is the library's own; Snag never reads or logs tokens. SUPABASE_SETUP suggests turning off "allow new users to sign up" after the first sign-in.
- **Where sync sits:** it does not replace the storage layer. The local store stays the source of truth for the screen and a sync engine reconciles it with the cloud afterwards, applying cloud changes only through the same serialized `commit` every edit uses. Components, local migrations and Export/Import are unchanged. The brief's "repository behind the same interface" is met by `CloudRepository`, which the Supabase implementation and an in-memory test double both satisfy.
- **Change tracking:** no per-edit queue. This device keeps, per account and record, a fingerprint of what both sides held at the last sync (`snag:syncmeta:<user id>`, apart from the data). Whatever differs is "waiting", so offline edits cannot be dropped, a failed push stays pending, and retries are automatic (5s, 15s, 1m, 5m, plus on focus, on coming online and on a 2 minute timer).
- **Conflicts:** per record. Changed on one side only: that side wins. Both: the later change wins (this device's change time against the server's `updated_at`; ties go to the cloud) and the other version is kept in the conflict list in Settings. Price observations and the check log merge by id (union) and are never rewritten. Edited here but deleted elsewhere (or the reverse): the edit wins and the record is kept, with a note. A list or item is never removed while this device holds new unsynced children for it, and a child added elsewhere to something deleted here keeps its parent. A merge that would leave the data inconsistent (for example an item marked purchased before its purchase row arrived) is refused and retried, never applied.
- **Limits:** "later" uses this device's clock for its own changes (clock skew can pick the wrong winner for a same-record clash within seconds); no per-field merge (the whole record is replaced); deletions are inferred from absence plus the remembered fingerprint (no tombstones), guarded: a cloud that is empty while this device remembers syncing with it, or a sync that would remove more than half of this device's records (minimum 5), stops and asks instead of acting.
- **First sign-in:** nothing is written until the owner chooses. Empty cloud: upload this device (backup file first). Cloud has data: both summaries are shown; Keep both (the default; this device's records are re-identified and marked "from this device"), Use the cloud (device backup first), or Replace the cloud (typed `REPLACE CLOUD`; backups of both sides first). A device with only the untouched sample data defaults to Use the cloud. Every failure before the final local write leaves local data untouched.
- **Cloud rows** carry `schema_version`; rows from a newer version are refused.

## 2026-11-23 — PROPOSED: scheduled price checks (not built)

- **Idea:** a Vercel cron job that reads each owner's wanted items with links and runs the existing check-price logic server-side, writing `price_observations` (source `auto`) and `price_checks` rows, so prices are fresh without opening the app.
- **Requirements if built:** the Supabase **secret** key only inside the serverless function (a Vercel environment variable, never `VITE_`, never in the repo or client, never logged); reuse `api/_lib/priceCheck.ts` unchanged (SSRF boundary, robots.txt, honest User-Agent, no workarounds, typed failures) with the same variant honesty and labels; one request per item per run with pauses and a hard cap per run; the cron endpoint authenticated with Vercel's `CRON_SECRET` so strangers cannot trigger it; the secret key bypasses RLS, so the code must enforce ownership (explicit `user_id` on every write) and needs its own tests; append-only rows keep client sync safe (they arrive as new history).
- **Options:** (a) Vercel cron plus that function (recommended; daily jobs fit the free tier); (b) a Supabase scheduled Edge Function (a second runtime to maintain); (c) stay manual (current).
- **Risks:** bot blocking from datacenter addresses (Sephora already blocked from a laptop), retailers' terms for automated traffic, and the secret key's blast radius. No notifications.
- **Status:** PROPOSED, not implemented: it needs a live database to test properly and the secret key, which this session does not have and must not read.
