import {
  parseSnagData,
  type PriceCheck,
  type PriceObservation,
  type Product,
  type Purchase,
  type Settings,
  type ShoppingList,
  type SnagData,
  type Task,
} from '../domain'
import { err, ok, type Result } from '../shared/storage/result'
import {
  APPEND_ONLY,
  SETTINGS_ID,
  TABLES,
  type DomainRecord,
  type TableName,
} from './rows'

/**
 * The pure heart of sync: given what is on this device, what is in the cloud,
 * and what the two agreed on last time, decide what to pull, what to push and
 * what is a conflict. No network, no storage, no clock beyond `now`.
 *
 * Rules (documented for the owner in docs/ARCHITECTURE.md):
 * - Records are compared one by one against `base`, the version both sides
 *   held at the last successful sync. Only the side that changed wins
 *   automatically.
 * - Changed on both sides: the later change wins (this device's change time is
 *   when it was made here; the cloud's is the server clock). The losing version
 *   is kept in `conflicts` and shown, never silently dropped.
 * - Price observations and the check log are append-only: merged by id.
 * - Edited here but deleted elsewhere: the edit wins and the record returns.
 *   Deleted here but edited elsewhere: the edit wins too.
 * - A parent (list or item) is never removed while this device holds new,
 *   unsynced children for it.
 * - An item has at most one purchase, and is `purchased` exactly when it has
 *   one: a purchase edited in one place and undone in another keeps the item
 *   purchased; of two purchases for one item, the later one is kept.
 */

export type RecordKey = string
export const keyOf = (table: TableName, id: string): RecordKey =>
  `${table}:${id}`

export interface BaseEntry {
  /** Hash of the record both sides held at the last sync. */
  hash: string
  /** The cloud row's `updated_at` at the last sync. */
  remoteUpdatedAt: string
}

export interface ConflictNote {
  key: RecordKey
  table: TableName
  at: string
  /** Which version was kept. */
  kept: 'this-device' | 'cloud'
  /** Plain words, for the screen. */
  summary: string
  /** The version that lost, so nothing is ever gone for good. */
  discarded: unknown
}

export interface SyncMeta {
  version: 1
  userId: string
  base: Record<RecordKey, BaseEntry>
  /** When this device last changed a record, for "later change wins". */
  stamps: Record<RecordKey, { hash: string; at: string }>
  conflicts: ConflictNote[]
  lastSyncedAt: string | null
}

export function emptyMeta(userId: string): SyncMeta {
  return {
    version: 1,
    userId,
    base: {},
    stamps: {},
    conflicts: [],
    lastSyncedAt: null,
  }
}

export interface RemoteRecord<T = DomainRecord> {
  record: T
  /** The row's server `updated_at`, as an ISO string. */
  updatedAt: string
}

export interface RemoteSnapshot {
  lists: RemoteRecord<ShoppingList>[]
  products: RemoteRecord<Product>[]
  observations: RemoteRecord<PriceObservation>[]
  priceChecks: RemoteRecord<PriceCheck>[]
  purchases: RemoteRecord<Purchase>[]
  tasks: RemoteRecord<Task>[]
  settings: RemoteRecord<Settings> | null
}

export function emptyRemote(): RemoteSnapshot {
  return {
    lists: [],
    products: [],
    observations: [],
    priceChecks: [],
    purchases: [],
    tasks: [],
    settings: null,
  }
}

// --- hashing ----------------------------------------------------------------

function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`
  if (value !== null && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`).join(',')}}`
  }
  return JSON.stringify(value) ?? 'null'
}

/** A short fingerprint (cyrb53) of a record's content; equal content, equal hash. */
export function hashRecord(record: unknown): string {
  const text = canonical(record)
  let h1 = 0xdeadbeef
  let h2 = 0x41c6ce57
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i)
    h1 = Math.imul(h1 ^ ch, 2654435761)
    h2 = Math.imul(h2 ^ ch, 1597334677)
  }
  h1 =
    Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^
    Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 =
    Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^
    Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return `${(h2 >>> 0).toString(16).padStart(8, '0')}${(h1 >>> 0).toString(16).padStart(8, '0')}:${text.length}`
}

// --- flattening -------------------------------------------------------------

export interface Entry {
  key: RecordKey
  table: TableName
  id: string
  record: DomainRecord
  hash: string
}

function entry(table: TableName, id: string, record: DomainRecord): Entry {
  return { key: keyOf(table, id), table, id, record, hash: hashRecord(record) }
}

export function localEntries(data: SnagData): Map<RecordKey, Entry> {
  const map = new Map<RecordKey, Entry>()
  const add = (table: TableName, records: readonly DomainRecord[]) => {
    for (const record of records) {
      const e = entry(table, (record as { id: string }).id, record)
      map.set(e.key, e)
    }
  }
  add('lists', data.lists)
  add('products', data.products)
  add('price_observations', data.observations)
  add('price_checks', data.priceChecks)
  add('purchases', data.purchases)
  add('tasks', data.tasks)
  const settings = entry('settings', SETTINGS_ID, data.settings)
  map.set(settings.key, settings)
  return map
}

export interface RemoteEntry extends Entry {
  updatedAt: string
}

export function remoteEntries(
  remote: RemoteSnapshot,
): Map<RecordKey, RemoteEntry> {
  const map = new Map<RecordKey, RemoteEntry>()
  const add = (
    table: TableName,
    rows: readonly RemoteRecord<DomainRecord>[],
  ) => {
    for (const row of rows) {
      const e = entry(table, (row.record as { id: string }).id, row.record)
      map.set(e.key, { ...e, updatedAt: row.updatedAt })
    }
  }
  add('lists', remote.lists)
  add('products', remote.products)
  add('price_observations', remote.observations)
  add('price_checks', remote.priceChecks)
  add('purchases', remote.purchases)
  add('tasks', remote.tasks)
  if (remote.settings) {
    const e = entry('settings', SETTINGS_ID, remote.settings.record)
    map.set(e.key, { ...e, updatedAt: remote.settings.updatedAt })
  }
  return map
}

// --- summaries and first-sync helpers ---------------------------------------

export interface Summary {
  lists: number
  items: number
  purchases: number
  observations: number
  tasks: number
}

export function summarize(data: SnagData): Summary {
  return {
    lists: data.lists.length,
    items: data.products.length,
    purchases: data.purchases.length,
    observations: data.observations.length,
    tasks: data.tasks.length,
  }
}

export function summarizeRemote(remote: RemoteSnapshot): Summary {
  return {
    lists: remote.lists.length,
    items: remote.products.length,
    purchases: remote.purchases.length,
    observations: remote.observations.length,
    tasks: remote.tasks.length,
  }
}

export function isEmptySummary(s: Summary): boolean {
  return s.lists + s.items + s.purchases + s.observations + s.tasks === 0
}

export function remoteToData(
  remote: RemoteSnapshot,
  fallbackSettings: Settings,
): Result<SnagData, string> {
  return parseSnagData({
    lists: remote.lists.map((r) => r.record),
    products: remote.products.map((r) => r.record),
    observations: remote.observations.map((r) => r.record),
    priceChecks: remote.priceChecks.map((r) => r.record),
    purchases: remote.purchases.map((r) => r.record),
    tasks: remote.tasks.map((r) => r.record),
    settings: remote.settings?.record ?? fallbackSettings,
  })
}

/**
 * True when this device holds nothing but the untouched sample data: the same
 * items as the seed, no price history, no tasks, nothing edited. Used only to
 * pick a sensible default; the owner always confirms.
 */
export function isPristineSeed(local: SnagData, seed: SnagData): boolean {
  if (local.observations.length > 0 || local.priceChecks.length > 0)
    return false
  if (local.tasks.length > 0) return false
  const same = <T extends { id: string }>(a: readonly T[], b: readonly T[]) =>
    a.length === b.length &&
    a.every((x) => {
      const y = b.find((o) => o.id === x.id)
      return y !== undefined && stripTimes(x) === stripTimes(y)
    })
  return (
    same(local.lists, seed.lists) &&
    same(local.products, seed.products) &&
    same(local.purchases, seed.purchases) &&
    hashRecord(local.settings) === hashRecord(seed.settings)
  )
}

/** A record's content without the times the seed stamps on creation. */
function stripTimes(record: unknown): string {
  const copy = { ...(record as Record<string, unknown>) }
  for (const k of ['createdAt', 'updatedAt', 'recordedAt']) delete copy[k]
  return hashRecord(copy)
}

/**
 * "Keep both": this device's records re-identified so they cannot collide with
 * the cloud's, added alongside them. Lists are renamed so they can be told apart.
 */
export function remapForKeepBoth(
  local: SnagData,
  newToken: () => string,
): SnagData {
  const map = new Map<string, string>()
  const fresh = (old: string, kind: string) => {
    const id = `${kind}_${newToken()}`
    map.set(old, id)
    return id
  }
  const lists = local.lists.map((l) => ({
    ...l,
    id: fresh(l.id, 'list'),
    name: `${l.name} (from this device)`.slice(0, 200),
  }))
  const products = local.products.map((p) => ({
    ...p,
    id: fresh(p.id, 'product'),
    listId: map.get(p.listId) as string,
  }))
  const observations = local.observations.map((o) => ({
    ...o,
    id: fresh(o.id, 'observation'),
    productId: map.get(o.productId) as string,
  }))
  const priceChecks = local.priceChecks.map((c) => ({
    ...c,
    id: fresh(c.id, 'check'),
    productId: map.get(c.productId) as string,
    ...(c.observationId !== undefined
      ? { observationId: map.get(c.observationId) as string }
      : {}),
  }))
  const purchases = local.purchases.map((p) => ({
    ...p,
    id: fresh(p.id, 'purchase'),
    productId: map.get(p.productId) as string,
  }))
  const tasks = local.tasks.map((t) => ({
    ...t,
    id: fresh(t.id, 'task'),
    productId: t.productId === null ? null : (map.get(t.productId) as string),
  }))
  return {
    lists,
    products,
    observations,
    priceChecks,
    purchases,
    tasks,
    settings: local.settings,
  }
}

export function concatData(cloud: SnagData, extra: SnagData): SnagData {
  return {
    lists: [...cloud.lists, ...extra.lists],
    products: [...cloud.products, ...extra.products],
    observations: [...cloud.observations, ...extra.observations],
    priceChecks: [...cloud.priceChecks, ...extra.priceChecks],
    purchases: [...cloud.purchases, ...extra.purchases],
    tasks: [...cloud.tasks, ...extra.tasks],
    settings: cloud.settings,
  }
}

// --- the plan -----------------------------------------------------------------

export interface PushPlan {
  upserts: {
    table: TableName
    id: string
    record: DomainRecord
    hash: string
  }[]
  deletes: { table: TableName; id: string }[]
}

export interface SyncPlan {
  /** What this device should hold afterwards (already checked as consistent). */
  merged: SnagData
  /** True when `merged` differs from the local data. */
  localChanged: boolean
  push: PushPlan
  /** Base entries for records already identical on both sides, or just pulled. */
  settled: Record<RecordKey, BaseEntry>
  /** Records to forget (gone on both sides). */
  forget: RecordKey[]
  conflicts: ConflictNote[]
  /** Records this device would delete because the cloud did. */
  localDeletes: number
}

const COLLECTION: Record<Exclude<TableName, 'settings'>, keyof SnagData> = {
  lists: 'lists',
  products: 'products',
  price_observations: 'observations',
  price_checks: 'priceChecks',
  purchases: 'purchases',
  tasks: 'tasks',
}

function describe(e: Entry): string {
  const r = e.record as Record<string, unknown>
  const label = (r.name ?? r.title ?? '') as string
  const noun: Record<TableName, string> = {
    lists: 'list',
    products: 'item',
    price_observations: 'price',
    price_checks: 'price check',
    purchases: 'purchase',
    tasks: 'task',
    settings: 'settings',
  }
  return label ? `${noun[e.table]} "${label}"` : noun[e.table]
}

export function planSync(input: {
  local: SnagData
  remote: RemoteSnapshot
  meta: SyncMeta
  now: string
}): Result<SyncPlan, string> {
  const { local, remote, meta, now } = input
  const L = localEntries(local)
  const R = remoteEntries(remote)
  const keys = new Set<RecordKey>([
    ...L.keys(),
    ...R.keys(),
    ...Object.keys(meta.base),
  ])

  const takeRemote = new Map<RecordKey, RemoteEntry>()
  const dropLocal = new Set<RecordKey>()
  const upserts = new Map<RecordKey, Entry>()
  const deletes: { table: TableName; id: string }[] = []
  const settled: Record<RecordKey, BaseEntry> = {}
  const forget: RecordKey[] = []
  const conflicts: ConflictNote[] = []

  const note = (
    e: Entry,
    kept: ConflictNote['kept'],
    summary: string,
    discarded: unknown,
  ) =>
    conflicts.push({
      key: e.key,
      table: e.table,
      at: now,
      kept,
      summary,
      discarded,
    })

  /** Purchases kept although the other side had deleted them. */
  const revivedPurchases = new Set<RecordKey>()

  const changedAt = (e: Entry): string => {
    const stamp = meta.stamps[e.key]
    return stamp && stamp.hash === e.hash ? stamp.at : now
  }

  for (const key of keys) {
    const l = L.get(key)
    const r = R.get(key)
    const b = meta.base[key]

    if (l && r) {
      if (l.hash === r.hash) {
        settled[key] = { hash: l.hash, remoteUpdatedAt: r.updatedAt }
        continue
      }
      if (APPEND_ONLY.has(l.table)) {
        // Immutable history: the same id with different content should not
        // happen; the cloud's copy is authoritative and nothing is lost.
        takeRemote.set(key, r)
        note(
          l,
          'cloud',
          `A ${describe(l)} differed from the cloud's copy; the cloud's was kept.`,
          l.record,
        )
        continue
      }
      const localChanged = !b || b.hash !== l.hash
      const remoteChanged = !b || b.remoteUpdatedAt !== r.updatedAt
      if (localChanged && !remoteChanged) upserts.set(key, l)
      else if (!localChanged && remoteChanged) takeRemote.set(key, r)
      else if (changedAt(l) > r.updatedAt) {
        upserts.set(key, l)
        note(
          l,
          'this-device',
          `Your ${describe(l)} was changed on this device and elsewhere; this device's later change was kept.`,
          r.record,
        )
      } else {
        takeRemote.set(key, r)
        note(
          l,
          'cloud',
          `Your ${describe(l)} was changed on this device and elsewhere; the later change from the cloud was kept.`,
          l.record,
        )
      }
    } else if (l && !r) {
      if (b && b.hash === l.hash && l.table !== 'settings') {
        dropLocal.add(key) // deleted elsewhere, untouched here
      } else {
        upserts.set(key, l)
        if (b) {
          if (l.table === 'purchases') revivedPurchases.add(key)
          note(
            l,
            'this-device',
            `Your ${describe(l)} was deleted elsewhere but changed here, so it was kept.`,
            null,
          )
        }
      }
    } else if (!l && r) {
      if (b && b.remoteUpdatedAt === r.updatedAt) {
        deletes.push({ table: r.table, id: r.id }) // deleted here, untouched elsewhere
      } else {
        takeRemote.set(key, r)
        if (b) {
          if (r.table === 'purchases') revivedPurchases.add(key)
          note(
            r,
            'cloud',
            `A ${describe(r)} was deleted on this device but changed elsewhere, so it was kept.`,
            null,
          )
        }
      }
    } else if (b) {
      forget.push(key)
    }
  }

  // Build the merged data from local, applying pulls and local removals.
  const merged: SnagData = {
    lists: [...local.lists],
    products: [...local.products],
    observations: [...local.observations],
    priceChecks: [...local.priceChecks],
    purchases: [...local.purchases],
    tasks: [...local.tasks],
    settings: local.settings,
  }
  const apply = (e: Entry, remoteRecord?: DomainRecord) => {
    if (e.table === 'settings') {
      if (remoteRecord) merged.settings = remoteRecord as Settings
      return
    }
    const name = COLLECTION[e.table]
    const list = merged[name] as { id: string }[]
    const index = list.findIndex((x) => x.id === e.id)
    if (remoteRecord === undefined) {
      if (index >= 0) list.splice(index, 1)
    } else if (index >= 0) list[index] = remoteRecord as { id: string }
    else list.push(remoteRecord as { id: string })
  }
  for (const key of dropLocal) apply(L.get(key) as Entry)
  for (const [, r] of takeRemote) apply(r, r.record)

  // Never orphan unsynced children: if a parent was removed here but this
  // device holds new or changed children for it, the parent comes back.
  const dirty = (e: Entry | undefined): boolean => {
    if (!e) return false
    const b = meta.base[e.key]
    return !b || b.hash !== e.hash
  }
  const resurrect = (table: 'lists' | 'products', id: string, why: string) => {
    const e = L.get(keyOf(table, id))
    if (
      !e ||
      (merged[COLLECTION[table]] as { id: string }[]).some((x) => x.id === id)
    )
      return
    ;(merged[COLLECTION[table]] as { id: string }[]).push(
      e.record as { id: string },
    )
    upserts.set(e.key, e)
    dropLocal.delete(e.key)
    note(
      e,
      'this-device',
      `A ${describe(e)} was deleted elsewhere, but ${why} here, so it was kept.`,
      null,
    )
  }
  const children: [keyof SnagData, TableName, string][] = [
    ['products', 'products', 'listId'],
    ['observations', 'price_observations', 'productId'],
    ['priceChecks', 'price_checks', 'productId'],
    ['purchases', 'purchases', 'productId'],
    ['tasks', 'tasks', 'productId'],
  ]
  // Lists first, then items (an item resurrected for its children may itself need its list).
  for (let pass = 0; pass < 2; pass++) {
    for (const [collection, table, parentField] of children) {
      for (const child of merged[collection] as unknown as Record<
        string,
        unknown
      >[]) {
        const parentId = child[parentField]
        if (typeof parentId !== 'string') continue
        const parentTable = parentField === 'listId' ? 'lists' : 'products'
        const exists = (merged[parentTable] as { id: string }[]).some(
          (x) => x.id === parentId,
        )
        if (exists) continue
        const e = L.get(keyOf(table, child.id as string))
        const childKey = keyOf(table, child.id as string)
        if (dirty(e) && !takeRemote.has(childKey)) {
          resurrect(
            parentTable,
            parentId,
            `a ${describe(e as Entry)} was added or changed`,
          )
        } else if (takeRemote.has(childKey)) {
          // The cloud has a newer child of something deleted here: keep both.
          const parent = R.get(keyOf(parentTable, parentId))
          if (parent) {
            ;(merged[parentTable] as { id: string }[]).push(
              parent.record as { id: string },
            )
            takeRemote.set(parent.key, parent)
            const at = deletes.findIndex(
              (d) => d.table === parentTable && d.id === parentId,
            )
            if (at >= 0) deletes.splice(at, 1)
            note(
              parent,
              'cloud',
              `A ${describe(parent)} was deleted on this device, but something was added to it elsewhere, so it was kept.`,
              null,
            )
          }
        }
      }
    }
  }
  // Whatever is still orphaned belongs to something deleted: it goes too.
  const have = (name: 'lists' | 'products', id: string) =>
    (merged[name] as { id: string }[]).some((x) => x.id === id)
  merged.products = merged.products.filter((p) => have('lists', p.listId))
  const gone = <T extends { productId: string }>(items: T[]) =>
    items.filter((i) => have('products', i.productId))
  merged.observations = gone(merged.observations)
  merged.priceChecks = gone(merged.priceChecks)
  merged.purchases = gone(merged.purchases)
  merged.tasks = merged.tasks.filter(
    (t) => t.productId === null || have('products', t.productId),
  )
  // Purchases and item status are separate records but one fact. An edit that
  // beats an undo (possibly followed by recording again) would otherwise leave
  // them contradicting each other, and every later sync would be refused.
  const byProduct = new Map<string, Purchase[]>()
  for (const p of merged.purchases) {
    byProduct.set(p.productId, [...(byProduct.get(p.productId) ?? []), p])
  }
  const timeOf = (p: Purchase): string => {
    const key = keyOf('purchases', p.id)
    const mine = L.get(key)
    const theirs = R.get(key)
    // The server's time for anything the cloud holds as-is.
    if (theirs && (takeRemote.has(key) || theirs.hash === mine?.hash)) {
      return theirs.updatedAt
    }
    return changedAt(mine as Entry)
  }
  for (const [productId, found] of byProduct) {
    const [kept, ...extra] = [...found].sort((a, b) =>
      timeOf(b).localeCompare(timeOf(a)),
    ) as [Purchase, ...Purchase[]]
    const product = merged.products.find((p) => p.id === productId) as Product
    for (const loser of extra) {
      const key = keyOf('purchases', loser.id)
      const e = entry('purchases', loser.id, loser)
      const fromCloud = takeRemote.delete(key)
      upserts.delete(key)
      if (R.has(key)) deletes.push({ table: 'purchases', id: loser.id })
      else forget.push(key)
      merged.purchases = merged.purchases.filter((p) => p.id !== loser.id)
      // Replaces any earlier "it was kept" note about this record.
      const earlier = conflicts.findIndex((c) => c.key === key)
      if (earlier >= 0) conflicts.splice(earlier, 1)
      note(
        e,
        fromCloud ? 'this-device' : 'cloud',
        `"${product.name}" had two different purchase records; the later one was kept.`,
        loser,
      )
    }
    const disputed =
      extra.length > 0 || revivedPurchases.has(keyOf('purchases', kept.id))
    if (disputed && product.status !== 'purchased') {
      const key = keyOf('products', productId)
      const fixed: Product = { ...product, status: 'purchased' }
      const fromCloud = takeRemote.delete(key)
      delete settled[key]
      upserts.set(key, entry('products', productId, fixed))
      merged.products = merged.products.map((p) =>
        p.id === productId ? fixed : p,
      )
      note(
        entry('products', productId, product),
        fromCloud ? 'this-device' : 'cloud',
        `A purchase of "${product.name}" was undone in one place and changed in another, so the item stays purchased.`,
        product,
      )
    }
  }

  // A check pointing at a price that is no longer there goes with it.
  const obsIds = new Set(merged.observations.map((o) => o.id))
  merged.priceChecks = merged.priceChecks.filter(
    (c) => c.observationId === undefined || obsIds.has(c.observationId),
  )

  const checked = parseSnagData(merged)
  if (!checked.ok) {
    return err(
      `Syncing would leave the data inconsistent (${checked.error}); nothing was changed.`,
    )
  }

  const localHash = (d: SnagData) => hashRecord(d)
  const localChanged = localHash(checked.value) !== localHash(local)
  const finalLocal = localEntries(checked.value)

  // Everything taken from the cloud is, by definition, settled.
  for (const [key, r] of takeRemote) {
    if (finalLocal.has(key))
      settled[key] = { hash: r.hash, remoteUpdatedAt: r.updatedAt }
  }
  const localDeletes = [...dropLocal].filter((k) => !finalLocal.has(k)).length
  for (const key of dropLocal) if (!finalLocal.has(key)) forget.push(key)

  return ok({
    merged: checked.value,
    localChanged,
    push: {
      upserts: [...upserts.values()]
        .filter((e) => finalLocal.has(e.key))
        .map((e) => ({
          table: e.table,
          id: e.id,
          record: e.record,
          hash: e.hash,
        })),
      deletes,
    },
    settled,
    forget,
    conflicts,
    localDeletes,
  })
}

/** Everything in `data` as upserts (first upload, or replacing the cloud). */
export function fullPush(data: SnagData): PushPlan {
  const upserts: PushPlan['upserts'] = []
  const all = localEntries(data)
  for (const table of TABLES) {
    for (const e of all.values()) {
      if (e.table === table) {
        upserts.push({ table, id: e.id, record: e.record, hash: e.hash })
      }
    }
  }
  return { upserts, deletes: [] }
}

/** How many records on this device differ from what was last synced. */
export function pendingCount(local: SnagData, meta: SyncMeta | null): number {
  const L = localEntries(local)
  if (!meta) return L.size
  let n = 0
  for (const e of L.values()) {
    if (meta.base[e.key]?.hash !== e.hash) n += 1
  }
  for (const key of Object.keys(meta.base)) if (!L.has(key)) n += 1
  return n
}

/** Records the time this device changed each record, for "later change wins". */
export function updateStamps(
  meta: SyncMeta,
  local: SnagData,
  now: string,
): SyncMeta {
  const L = localEntries(local)
  const stamps: SyncMeta['stamps'] = {}
  for (const e of L.values()) {
    if (meta.base[e.key]?.hash === e.hash) continue // unchanged since last sync
    const old = meta.stamps[e.key]
    stamps[e.key] = old && old.hash === e.hash ? old : { hash: e.hash, at: now }
  }
  return { ...meta, stamps }
}
