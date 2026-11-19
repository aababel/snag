import type { Result } from './result'

/** Failures raised by a storage backend itself. */
export type AdapterError =
  | { kind: 'unavailable'; cause: unknown }
  | { kind: 'quota-exceeded'; cause: unknown }

/** Everything a versioned read or write can fail with. */
export type StorageError =
  | AdapterError
  | { kind: 'corrupt-json'; key: string }
  | { kind: 'invalid-envelope'; key: string }
  | { kind: 'validation-failed'; key: string; message: string }
  | { kind: 'unsupported-version'; key: string; found: number; current: number }
  | {
      kind: 'migration-failed'
      key: string
      fromVersion: number
      message: string
    }
  | { kind: 'serialization-failed'; key: string; message: string }

/**
 * Raw string key-value backend. Promise-based so a remote backend (for example
 * Supabase) can replace localStorage without changing callers. Implementations
 * must return errors rather than throw.
 */
export interface StorageAdapter {
  /** Resolves to `null` when the key does not exist. */
  get(key: string): Promise<Result<string | null, AdapterError>>
  set(key: string, value: string): Promise<Result<void, AdapterError>>
  remove(key: string): Promise<Result<void, AdapterError>>
}

/**
 * Caller-supplied check for untrusted data. Return `ok` with the typed value,
 * or `err` with a human-readable reason.
 */
export type Validator<T> = (input: unknown) => Result<T, string>

/** Upgrades data from one schema version to the next (N to N + 1). May throw. */
export type Migration = (data: unknown) => unknown
