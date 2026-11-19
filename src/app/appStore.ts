import { createVersionedStore, type StorageAdapter } from '../shared/storage'

/**
 * Current schema version for everything Snag persists. Bump it, and add a
 * migration, whenever the stored shape changes.
 */
export const SCHEMA_VERSION = 1

export function createAppStore(adapter: StorageAdapter) {
  return createVersionedStore({ adapter, schemaVersion: SCHEMA_VERSION })
}
