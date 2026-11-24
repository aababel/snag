import type { StorageAdapter } from '../shared/storage'
import { err, ok, type Result } from '../shared/storage/result'
import { emptyMeta, type SyncMeta } from './plan'

/**
 * What this device remembers about its last sync with the cloud, per account.
 * It lives under its own key, apart from the data, and holds only bookkeeping:
 * fingerprints, timestamps and the conflict notes. Losing it never loses data;
 * the next sign-in just asks how to combine the two sides again.
 */

const key = (userId: string) => `snag:syncmeta:${userId}`
const MAX_CONFLICTS = 25

function isMeta(value: unknown, userId: string): value is SyncMeta {
  if (typeof value !== 'object' || value === null) return false
  const m = value as Partial<SyncMeta>
  return (
    m.version === 1 &&
    m.userId === userId &&
    typeof m.base === 'object' &&
    m.base !== null &&
    typeof m.stamps === 'object' &&
    m.stamps !== null &&
    Array.isArray(m.conflicts)
  )
}

export interface MetaStore {
  /** `null` when this device has never synced as this account. */
  load(userId: string): Promise<Result<SyncMeta | null, string>>
  save(meta: SyncMeta): Promise<Result<void, string>>
  clear(userId: string): Promise<Result<void, string>>
}

export function createMetaStore(adapter: StorageAdapter): MetaStore {
  return {
    async load(userId) {
      const raw = await adapter.get(key(userId))
      if (!raw.ok)
        return err('This browser would not let Snag read its sync notes.')
      if (raw.value === null) return ok(null)
      try {
        const parsed: unknown = JSON.parse(raw.value)
        // Unreadable notes mean "never synced": safe, because the next step
        // asks before combining anything.
        return ok(isMeta(parsed, userId) ? parsed : null)
      } catch {
        return ok(null)
      }
    },
    async save(meta) {
      const trimmed: SyncMeta = {
        ...meta,
        conflicts: meta.conflicts.slice(-MAX_CONFLICTS),
      }
      const written = await adapter.set(
        key(meta.userId),
        JSON.stringify(trimmed),
      )
      return written.ok
        ? ok(undefined)
        : err('This browser would not let Snag save its sync notes.')
    },
    async clear(userId) {
      const removed = await adapter.remove(key(userId))
      return removed.ok ? ok(undefined) : err('Could not clear the sync notes.')
    },
  }
}

export { emptyMeta }
