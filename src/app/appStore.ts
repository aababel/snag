import {
  addSuggestionDiscountDefault,
  backfillSeedLinks,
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
export const SCHEMA_VERSION = 3

/**
 * Keyed by the version being upgraded FROM. 1 to 2: seed product links.
 * 2 to 3: suggested-target discount setting.
 */
export const MIGRATIONS: Readonly<Record<number, Migration>> = {
  1: backfillSeedLinks,
  2: addSuggestionDiscountDefault,
}

export function createAppStore(adapter: StorageAdapter) {
  return createVersionedStore({
    adapter,
    schemaVersion: SCHEMA_VERSION,
    migrations: MIGRATIONS,
  })
}
