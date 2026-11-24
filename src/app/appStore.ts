import {
  addSuggestionDiscountDefault,
  addObservationProvenance,
  allowUnknownPricePaid,
  backfillSeedLinks,
  pricePaidFromItemAndDiscount,
} from '../domain/migrations'
import {
  createVersionedStore,
  type Migration,
  type StorageAdapter,
} from '../shared/storage'

/**
 * Current schema version for everything Snag persists. Bump it, and add a
 * migration, whenever the stored shape changes.
 */
export const SCHEMA_VERSION = 6

/**
 * Keyed by the version being upgraded FROM. 1 to 2: seed product links.
 * 2 to 3: suggested-target discount setting.
 * 3 to 4: a purchase holds the price paid instead of item price and discount.
 * 4 to 5: the price paid may be unknown (`null`).
 * 5 to 6: price provenance (manual or automatic) and the check log.
 */
export const MIGRATIONS: Readonly<Record<number, Migration>> = {
  1: backfillSeedLinks,
  2: addSuggestionDiscountDefault,
  3: pricePaidFromItemAndDiscount,
  4: allowUnknownPricePaid,
  5: addObservationProvenance,
}

export function createAppStore(adapter: StorageAdapter) {
  return createVersionedStore({
    adapter,
    schemaVersion: SCHEMA_VERSION,
    migrations: MIGRATIONS,
  })
}
