import { backfillSeedLinks } from '../domain/migrations'
import {
  createVersionedStore,
  type Migration,
  type StorageAdapter,
} from '../shared/storage'

/**
 * Current schema version for everything Snag persists. Bump it, and add a
 * migration, whenever the stored shape changes.
 */
export const SCHEMA_VERSION = 2

/** Keyed by the version being upgraded FROM. 1 to 2: seed product links. */
export const MIGRATIONS: Readonly<Record<number, Migration>> = {
  1: backfillSeedLinks,
}

export function createAppStore(adapter: StorageAdapter) {
  return createVersionedStore({
    adapter,
    schemaVersion: SCHEMA_VERSION,
    migrations: MIGRATIONS,
  })
}
