export { createLocalStorageAdapter } from './localStorageAdapter'
export { createMemoryAdapter } from './memoryAdapter'
export { err, ok } from './result'
export type { Result } from './result'
export type {
  AdapterError,
  Migration,
  StorageAdapter,
  StorageError,
  Validator,
} from './types'
export { createVersionedStore } from './versionedStore'
export type { VersionedStore, VersionedStoreOptions } from './versionedStore'
