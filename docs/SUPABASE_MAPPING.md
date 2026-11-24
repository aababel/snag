# Supabase mapping

Derived from `src/domain/schema.ts` (schema version 6) and `src/sync/rows.ts`; if they disagree, the code wins and this file is wrong. Migration: `supabase/migrations/20261123000000_init_snag_schema.sql`.

General rules: money is `bigint` integer cents (`NULL` = not set, never zero); app ids are text chosen by the app, so primary keys are `(user_id, id)` and foreign keys include `user_id`; `user_id` defaults to `auth.uid()` and cannot be changed; every table has the server-set `updated_at` and a `schema_version`; dates are `date`, timestamps `timestamptz` (read back as ISO with `Z`).

| App record (`SnagData`) | Table | Notes |
|---|---|---|
| `lists[]` | `lists` | `createdAt` → `created_at`; `occasion` optional → `NULL` |
| `products[]` | `products` | `listId` → `list_id` (FK, cascade); `referenceCents/targetCents/considerCents` → `*_cents`; `updatedAt` → `app_updated_at` (the server's `updated_at` is separate and drives sync); check `consider >= target` |
| `observations[]` | `price_observations` | append-only (no update privilege or policy, plus a trigger); `source` in (`manual`,`auto`); `confidence` in (`owner-entered`,`auto-variant-not-confirmed`,`auto-variant-matched`), so `live`/`verified` are impossible; check ties `source`, `confidence`, `checked_url`, `page_availability` together like `priceObservationSchema`; `pageAvailability` → `page_availability` |
| `priceChecks[]` | `price_checks` | append-only; `outcome` ok/failed with the same field rules as `priceCheckSchema`; `observationId` → FK to `price_observations` |
| `purchases[]` | `purchases` | `paidCents` nullable (bought, price unknown); `purchasedOn`, `returnDeadline` dates, nullable |
| `tasks[]` | `tasks` | `kind` enum; a `promotion` requires `source_note`; `productId` nullable FK |
| `settings` | `settings` | one row per owner (`user_id` is the key); `budgetCents` nullable |

Not stored in the cloud: the theme preference, the sync notes (`snag:syncmeta:<user id>`), and the unreadable-data backup key. Those stay on the device.

## Row level security

Every table: RLS enabled **and forced**; `anon` and `public` have no privileges; `authenticated` has select/insert/update/delete (select/insert/delete only on the two append-only tables); each policy is `user_id = (select auth.uid())` for `using` and `with check`. Append-only tables have no update policy by design.

## Validation on the way back

Every row read from the cloud passes through the same zod schemas as local storage and imports (`fromRow`); one invalid row makes the whole pull fail with nothing applied. Rows with `schema_version` above 6 are refused.
