import { err, ok } from './result'
import type { AdapterError, StorageAdapter } from './types'

/**
 * In-memory backend for tests. `failWith` makes every call fail with the given
 * error so failure paths can be exercised deterministically.
 */
export function createMemoryAdapter(
  options: { failWith?: AdapterError } = {},
): StorageAdapter & { entries: ReadonlyMap<string, string> } {
  const map = new Map<string, string>()
  const { failWith } = options
  return {
    entries: map,
    get: async (key) => (failWith ? err(failWith) : ok(map.get(key) ?? null)),
    set: async (key, value) => {
      if (failWith) return err(failWith)
      map.set(key, value)
      return ok(undefined)
    },
    remove: async (key) => {
      if (failWith) return err(failWith)
      map.delete(key)
      return ok(undefined)
    },
  }
}
