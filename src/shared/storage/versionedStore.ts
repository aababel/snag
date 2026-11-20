import { err, ok, type Result } from './result'
import type {
  Migration,
  StorageAdapter,
  StorageError,
  Validator,
} from './types'

const KEY_PREFIX = 'snag:'

/** The key as the backend sees it, which is what `storage` events report. */
export function namespacedKey(key: string): string {
  return `${KEY_PREFIX}${key}`
}

type Envelope = { schemaVersion: number; data: unknown }

export interface VersionedStore {
  /**
   * Reads, migrates, and validates the value at `key`. Resolves to `null` when
   * the key is absent. Reads never write: a migrated value is returned but not
   * saved until the caller calls `write`.
   */
  read<T>(
    key: string,
    validate: Validator<T>,
  ): Promise<Result<T | null, StorageError>>
  /** Stores `data` wrapped in an envelope at the current schema version. */
  write(key: string, data: unknown): Promise<Result<void, StorageError>>
  remove(key: string): Promise<Result<void, StorageError>>
  /**
   * Copies the stored string at `from` to `to` byte for byte, without parsing,
   * so even unreadable data can be kept before it is replaced. Resolves to
   * `false` when there was nothing at `from`.
   */
  copyRaw(from: string, to: string): Promise<Result<boolean, StorageError>>
}

export interface VersionedStoreOptions {
  adapter: StorageAdapter
  /** Current schema version; a positive integer. */
  schemaVersion: number
  /** Keyed by the version being upgraded FROM; each step yields version + 1. */
  migrations?: Readonly<Record<number, Migration>>
}

function isEnvelope(value: unknown): value is Envelope {
  if (typeof value !== 'object' || value === null) return false
  const candidate = value as Record<string, unknown>
  return (
    'data' in candidate &&
    typeof candidate.schemaVersion === 'number' &&
    Number.isInteger(candidate.schemaVersion) &&
    candidate.schemaVersion >= 1
  )
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/**
 * Wraps an adapter with a namespaced key (`snag:`), a `{ schemaVersion, data }`
 * envelope, stepwise migrations, and caller-supplied validation. Stored data is
 * never trusted: it must pass the validator after migration.
 */
export function createVersionedStore(
  options: VersionedStoreOptions,
): VersionedStore {
  const { adapter, schemaVersion, migrations = {} } = options
  if (!Number.isInteger(schemaVersion) || schemaVersion < 1) {
    throw new RangeError('schemaVersion must be a positive integer')
  }

  const fullKey = namespacedKey

  return {
    async read<T>(key: string, validate: Validator<T>) {
      const raw = await adapter.get(fullKey(key))
      if (!raw.ok) return raw
      if (raw.value === null) return ok(null)

      let parsed: unknown
      try {
        parsed = JSON.parse(raw.value)
      } catch {
        return err({ kind: 'corrupt-json', key } as const)
      }
      if (!isEnvelope(parsed))
        return err({ kind: 'invalid-envelope', key } as const)

      if (parsed.schemaVersion > schemaVersion) {
        return err({
          kind: 'unsupported-version',
          key,
          found: parsed.schemaVersion,
          current: schemaVersion,
        } as const)
      }

      let data = parsed.data
      for (let v = parsed.schemaVersion; v < schemaVersion; v++) {
        const migrate = migrations[v]
        if (!migrate) {
          // No upgrade path from this version: treat it as unsupported.
          return err({
            kind: 'unsupported-version',
            key,
            found: parsed.schemaVersion,
            current: schemaVersion,
          } as const)
        }
        try {
          data = migrate(data)
        } catch (error) {
          return err({
            kind: 'migration-failed',
            key,
            fromVersion: v,
            message: messageOf(error),
          } as const)
        }
      }

      const validated = validate(data)
      if (!validated.ok) {
        return err({
          kind: 'validation-failed',
          key,
          message: validated.error,
        } as const)
      }
      return ok(validated.value)
    },

    async write(key, data) {
      // JSON.stringify drops `undefined`, which would leave an unreadable envelope.
      if (data === undefined) {
        return err({
          kind: 'serialization-failed',
          key,
          message: 'undefined cannot be stored',
        } as const)
      }
      let serialized: string
      try {
        serialized = JSON.stringify({ schemaVersion, data } satisfies Envelope)
      } catch (error) {
        return err({
          kind: 'serialization-failed',
          key,
          message: messageOf(error),
        } as const)
      }
      return adapter.set(fullKey(key), serialized)
    },

    remove: (key) => adapter.remove(fullKey(key)),

    async copyRaw(from, to) {
      const raw = await adapter.get(fullKey(from))
      if (!raw.ok) return raw
      if (raw.value === null) return ok(false)
      const written = await adapter.set(fullKey(to), raw.value)
      return written.ok ? ok(true) : written
    },
  }
}
