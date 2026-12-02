import type { SupabaseClient } from '@supabase/supabase-js'
import { err, ok, type Result } from '../shared/storage/result'
import {
  emptyRemote,
  keyOf,
  type PushPlan,
  type RecordKey,
  type RemoteRecord,
  type RemoteSnapshot,
} from './plan'
import {
  APPEND_ONLY,
  fromRow,
  SETTINGS_ID,
  toRow,
  WRITE_ORDER,
  type DomainRecord,
  type Row,
  type TableName,
} from './rows'

/**
 * The cloud side of sync, behind an interface so the engine and its tests never
 * need a real Supabase project. The Supabase implementation only ever acts as
 * the signed-in user: row level security (supabase/migrations) is what keeps
 * one owner's rows from another, and the publishable key is all it holds.
 */

export type SyncError =
  | { kind: 'network'; message: string }
  | { kind: 'blocked'; message: string }
  | { kind: 'auth'; message: string }
  | { kind: 'server'; message: string }
  | { kind: 'invalid-data'; message: string }

export interface PushResult {
  /** Records that reached the cloud, with the row's new `updated_at` if known. */
  applied: { key: RecordKey; updatedAt: string | null }[]
  /** Set when a write failed; later records were not attempted. */
  error: SyncError | null
}

export interface CloudRepository {
  pull(): Promise<Result<RemoteSnapshot, SyncError>>
  push(plan: PushPlan): Promise<PushResult>
  /** Removes every row this owner has in the cloud (used only by "replace the cloud"). */
  deleteAll(): Promise<Result<void, SyncError>>
}

const PAGE = 1000
const CHUNK = 200

interface PostgrestLikeError {
  message?: string
  code?: string
  status?: number
}

export function classifyError(error: unknown): SyncError {
  const e = (error ?? {}) as PostgrestLikeError
  const message =
    typeof e.message === 'string' && e.message ? e.message : 'Unknown error'
  const offline = typeof navigator !== 'undefined' && navigator.onLine === false
  if (offline || /timeout/i.test(message)) {
    return { kind: 'network', message: 'You appear to be offline.' }
  }
  // The browser reports a blocked or failed request as "Failed to fetch" (Chrome,
  // Firefox) or "Load failed" (Safari) whether or not the device is online, so
  // this is not proof of being offline. Say what happened, with the browser's
  // own words, instead of hiding a CORS or content-blocker failure.
  if (/failed to fetch|network|load failed|fetch failed/i.test(message)) {
    return {
      kind: 'blocked',
      message: `The cloud request did not go through (the browser said "${message}"). Your device reports being online, so something may be blocking the request. Nothing on this device was changed.`,
    }
  }
  if (
    e.status === 401 ||
    e.status === 403 ||
    e.code === 'PGRST301' ||
    /jwt/i.test(message)
  ) {
    return { kind: 'auth', message: 'Your sign-in has expired. Sign in again.' }
  }
  return { kind: 'server', message }
}

type Collection = keyof RemoteSnapshot
const COLLECTION_OF: Record<
  Exclude<TableName, 'settings'>,
  Exclude<Collection, 'settings'>
> = {
  lists: 'lists',
  products: 'products',
  price_observations: 'observations',
  price_checks: 'priceChecks',
  purchases: 'purchases',
  tasks: 'tasks',
}

export function createSupabaseRepository(
  client: SupabaseClient,
  userId: string,
): CloudRepository {
  async function pullTable(
    table: TableName,
  ): Promise<Result<RemoteRecord<DomainRecord>[], SyncError>> {
    const out: RemoteRecord<DomainRecord>[] = []
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await client
        .from(table)
        .select('*')
        .order(table === 'settings' ? 'user_id' : 'id')
        .range(from, from + PAGE - 1)
      if (error) return err(classifyError(error))
      const rows = (data ?? []) as Row[]
      for (const row of rows) {
        const record = fromRow(table, row)
        if (!record.ok)
          return err({ kind: 'invalid-data', message: record.error })
        out.push({
          record: record.value,
          updatedAt: new Date(String(row.updated_at)).toISOString(),
        })
      }
      if (rows.length < PAGE) break
    }
    return ok(out)
  }

  return {
    async pull() {
      const snapshot = { ...emptyRemote() } as unknown as Record<
        string,
        unknown
      >
      for (const table of WRITE_ORDER) {
        const rows = await pullTable(table)
        if (!rows.ok) return rows
        if (table === 'settings') snapshot.settings = rows.value[0] ?? null
        else snapshot[COLLECTION_OF[table]] = rows.value
      }
      return ok(snapshot as unknown as RemoteSnapshot)
    },

    async push(plan) {
      const applied: PushResult['applied'] = []
      // Deletes first, children before parents, so a re-created record cannot
      // collide with its own old row.
      for (const table of [...WRITE_ORDER].reverse()) {
        const ids = plan.deletes
          .filter((d) => d.table === table)
          .map((d) => d.id)
        for (let i = 0; i < ids.length; i += CHUNK) {
          const chunk = ids.slice(i, i + CHUNK)
          const { error } = await client.from(table).delete().in('id', chunk)
          if (error) return { applied, error: classifyError(error) }
          for (const id of chunk)
            applied.push({ key: keyOf(table, id), updatedAt: null })
        }
      }
      for (const table of WRITE_ORDER) {
        const items = plan.upserts.filter((u) => u.table === table)
        for (let i = 0; i < items.length; i += CHUNK) {
          const chunk = items.slice(i, i + CHUNK)
          const rows = chunk.map((u) => ({
            user_id: userId,
            ...(table === 'settings' ? {} : { id: u.id }),
            ...toRow(table, u.record),
          }))
          const appendOnly = APPEND_ONLY.has(table)
          const { data, error } = await client
            .from(table)
            .upsert(rows, {
              onConflict: table === 'settings' ? 'user_id' : 'user_id,id',
              // History is never rewritten: an existing id is left alone.
              ignoreDuplicates: appendOnly,
            })
            .select(
              table === 'settings' ? 'user_id,updated_at' : 'id,updated_at',
            )
          if (error) return { applied, error: classifyError(error) }
          const stamps = new Map<string, string>()
          for (const row of (data ?? []) as unknown as Row[]) {
            stamps.set(
              table === 'settings' ? SETTINGS_ID : String(row.id),
              new Date(String(row.updated_at)).toISOString(),
            )
          }
          for (const u of chunk) {
            applied.push({
              key: keyOf(table, u.id),
              updatedAt: stamps.get(u.id) ?? null,
            })
          }
        }
      }
      return { applied, error: null }
    },

    async deleteAll() {
      // Lists cascade to items and everything under them; settings stand alone.
      for (const table of ['lists', 'settings'] as const) {
        const { error } = await client
          .from(table)
          .delete()
          .eq('user_id', userId)
        if (error) return err(classifyError(error))
      }
      return ok(undefined)
    },
  }
}

/**
 * An in-memory cloud for tests: same contract, with a server clock and the
 * ability to fail on demand. It enforces nothing the real database would not
 * (ids unique, append-only rows untouched by upserts).
 */
export function createMemoryCloud(
  options: {
    now?: () => string
    userId?: string
  } = {},
) {
  const now = options.now ?? (() => new Date().toISOString())
  const rows = new Map<
    RecordKey,
    { table: TableName; id: string; record: DomainRecord; updatedAt: string }
  >()
  const faults: { pull?: SyncError; push?: SyncError; deleteAll?: SyncError } =
    {}
  const log: string[] = []

  const repo: CloudRepository = {
    async pull() {
      log.push('pull')
      if (faults.pull) return err(faults.pull)
      const snapshot = { ...emptyRemote() } as unknown as Record<
        string,
        unknown
      >
      for (const table of WRITE_ORDER) {
        const mine = [...rows.values()].filter((r) => r.table === table)
        const list = mine.map((r) => ({
          record: r.record,
          updatedAt: r.updatedAt,
        }))
        if (table === 'settings') snapshot.settings = list[0] ?? null
        else snapshot[COLLECTION_OF[table]] = list
      }
      return ok(snapshot as unknown as RemoteSnapshot)
    },
    async push(plan) {
      log.push('push')
      if (faults.push) return { applied: [], error: faults.push }
      const applied: PushResult['applied'] = []
      for (const d of plan.deletes) {
        rows.delete(keyOf(d.table, d.id))
        // Cascade, like the foreign keys do.
        if (d.table === 'products' || d.table === 'lists') {
          for (const [k, r] of rows) {
            const rec = r.record as unknown as Record<string, unknown>
            if (rec.productId === d.id || rec.listId === d.id) rows.delete(k)
          }
        }
        applied.push({ key: keyOf(d.table, d.id), updatedAt: null })
      }
      for (const u of plan.upserts) {
        const key = keyOf(u.table, u.id)
        const existing = rows.get(key)
        if (existing && APPEND_ONLY.has(u.table)) {
          applied.push({ key, updatedAt: null })
          continue
        }
        const updatedAt = now()
        rows.set(key, { table: u.table, id: u.id, record: u.record, updatedAt })
        applied.push({ key, updatedAt })
      }
      return { applied, error: null }
    },
    async deleteAll() {
      log.push('deleteAll')
      if (faults.deleteAll) return err(faults.deleteAll)
      rows.clear()
      return ok(undefined)
    },
  }

  return {
    repo,
    rows,
    faults,
    log,
    /** Edits a record "from another device": new content, new server time. */
    setRecord(table: TableName, id: string, record: DomainRecord) {
      rows.set(keyOf(table, id), { table, id, record, updatedAt: now() })
    },
    removeRecord(table: TableName, id: string) {
      rows.delete(keyOf(table, id))
    },
    userId: options.userId ?? 'user-1',
  }
}
