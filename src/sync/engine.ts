import type { Mutation } from '../data/mutations'
import { replaceAll } from '../data/mutations'
import { parseSnagData, type SnagData } from '../domain'
import { err, ok, type Result } from '../shared/storage/result'
import type { CloudRepository, PushResult, SyncError } from './cloud'
import type { MetaStore } from './meta'
import {
  concatData,
  emptyMeta,
  fullPush,
  hashRecord,
  isEmptySummary,
  isPristineSeed,
  keyOf,
  localEntries,
  pendingCount,
  planSync,
  remapForKeepBoth,
  remoteEntries,
  remoteToData,
  summarize,
  summarizeRemote,
  updateStamps,
  type BaseEntry,
  type ConflictNote,
  type PushPlan,
  type RemoteSnapshot,
  type Summary,
  type SyncMeta,
  type SyncPlan,
} from './plan'

/**
 * Runs sync for one signed-in account. It never writes to this device's data
 * except through `commit` (the same serialized path every edit uses), never
 * writes to the cloud before the choice that allows it, and never reports
 * "synced" unless the cloud write succeeded.
 */

export type SyncPhase =
  | 'inactive'
  | 'starting'
  | 'needs-setup'
  | 'syncing'
  | 'synced'
  | 'offline'
  | 'error'

export type SetupReason = 'first-sign-in' | 'cloud-reset' | 'too-many-removals'

export interface SetupInfo {
  reason: SetupReason
  cloud: Summary
  local: Summary
  cloudEmpty: boolean
  /** The cloud holds nothing this device does not already hold: uploading replaces nothing. */
  uploadIsSafe: boolean
  /** This device has only the untouched sample data. */
  localIsSampleOnly: boolean
}

export interface SyncStatus {
  phase: SyncPhase
  /** Records on this device not yet in the cloud. */
  pending: number
  lastSyncedAt: string | null
  /** Plain words about the last failure, or `null`. */
  error: string | null
  setup: SetupInfo | null
  conflicts: readonly ConflictNote[]
  /** A one-off message about the last setup action. */
  notice: string | null
}

export interface EngineDeps {
  repo: CloudRepository
  metaStore: MetaStore
  userId: string
  getLocal: () => SnagData
  commit: <T>(mutation: Mutation<T>) => Promise<Result<T, string>>
  /** Saves a JSON copy for the owner; failing to do so stops the operation. */
  downloadBackup: (
    data: SnagData,
    label: string,
  ) => Promise<Result<void, string>>
  seed: () => SnagData
  newToken: () => string
  now: () => string
  setTimer?: (fn: () => void, ms: number) => unknown
  clearTimer?: (handle: unknown) => void
}

export const REPLACE_PHRASE = 'REPLACE CLOUD'
const DEBOUNCE_MS = 1500
const RETRY_MS = [5_000, 15_000, 60_000, 300_000]

export interface SyncEngine {
  getStatus(): SyncStatus
  subscribe(listener: () => void): () => void
  start(): Promise<void>
  stop(): void
  /** Call after every local change; syncs shortly after. */
  localChanged(): void
  syncNow(): Promise<void>
  uploadLocal(): Promise<void>
  useCloud(): Promise<void>
  keepBoth(): Promise<void>
  replaceCloud(typed: string): Promise<void>
  /** Forgets what was synced so the next sign-in asks how to combine again. Data is untouched. */
  resetLinkage(): Promise<void>
}

const BLOCKED_RETRY_MS = 1000

export function createSyncEngine(deps: EngineDeps): SyncEngine {
  const setTimer = deps.setTimer ?? ((fn, ms) => setTimeout(fn, ms))
  const clearTimer =
    deps.clearTimer ?? ((h) => clearTimeout(h as ReturnType<typeof setTimeout>))
  const listeners = new Set<() => void>()
  /**
   * A push the browser cancelled ("blocked") is tried once more after a pause.
   * On iPhone Safari a file download that starts just before a request can
   * cancel it, and pushes are safe to repeat (same ids, same content).
   */
  async function pushWithRetry(plan: PushPlan): Promise<PushResult> {
    const first = await deps.repo.push(plan)
    if (first.error?.kind !== 'blocked') return first
    await new Promise((resolve) => setTimeout(resolve, BLOCKED_RETRY_MS))
    return deps.repo.push(plan)
  }
  let meta: SyncMeta | null = null
  let status: SyncStatus = {
    phase: 'inactive',
    pending: 0,
    lastSyncedAt: null,
    error: null,
    setup: null,
    conflicts: [],
    notice: null,
  }
  let stopped = false
  let busy = false
  let again = false
  let retryHandle: unknown = null
  let debounceHandle: unknown = null
  let retryIndex = 0

  function set(change: Partial<SyncStatus>) {
    status = { ...status, ...change }
    for (const l of listeners) l()
  }

  function recount() {
    set({ pending: pendingCount(deps.getLocal(), meta) })
  }

  function fail(error: SyncError | string) {
    const message = typeof error === 'string' ? error : error.message
    const offline = typeof error !== 'string' && error.kind === 'network'
    set({ phase: offline ? 'offline' : 'error', error: message })
    recount()
    scheduleRetry()
  }

  function scheduleRetry() {
    if (stopped) return
    if (retryHandle !== null) clearTimer(retryHandle)
    const ms = RETRY_MS[Math.min(retryIndex, RETRY_MS.length - 1)] as number
    retryIndex += 1
    retryHandle = setTimer(() => {
      retryHandle = null
      void syncNow()
    }, ms)
  }

  function cancelTimers() {
    if (retryHandle !== null) clearTimer(retryHandle)
    if (debounceHandle !== null) clearTimer(debounceHandle)
    retryHandle = null
    debounceHandle = null
  }

  async function saveMeta(next: SyncMeta): Promise<boolean> {
    meta = next
    const saved = await deps.metaStore.save(next)
    return saved.ok
  }

  function baseFrom(
    current: SyncMeta,
    settled: Record<string, BaseEntry>,
    pushed: { key: string; hash: string; updatedAt: string | null }[],
    forget: string[],
  ): SyncMeta {
    const base = { ...current.base, ...settled }
    for (const p of pushed) {
      // Without the row's time (an append-only row that already existed) the
      // next pull settles it.
      if (p.updatedAt)
        base[p.key] = { hash: p.hash, remoteUpdatedAt: p.updatedAt }
    }
    for (const key of forget) delete base[key]
    return { ...current, base }
  }

  function appliedPushes(
    plan: PushPlan,
    applied: { key: string; updatedAt: string | null }[],
  ) {
    const hashes = new Map(
      plan.upserts.map((u) => [keyOf(u.table, u.id), u.hash]),
    )
    const upserted = applied
      .filter((a) => hashes.has(a.key))
      .map((a) => ({
        key: a.key,
        hash: hashes.get(a.key) as string,
        updatedAt: a.updatedAt,
      }))
    const deletedKeys = applied
      .filter(
        (a) =>
          !hashes.has(a.key) &&
          plan.deletes.some((d) => keyOf(d.table, d.id) === a.key),
      )
      .map((a) => a.key)
    return { upserted, deletedKeys }
  }

  async function describeSetup(
    reason: SetupReason,
    remote: RemoteSnapshot,
  ): Promise<SetupInfo> {
    const local = deps.getLocal()
    const cloud = summarizeRemote(remote)
    const L = localEntries(local)
    const R = remoteEntries(remote)
    const subset = [...R.values()].every((r) => L.get(r.key)?.hash === r.hash)
    return {
      reason,
      cloud,
      local: summarize(local),
      cloudEmpty: isEmptySummary(cloud),
      uploadIsSafe: isEmptySummary(cloud) || subset,
      localIsSampleOnly: isPristineSeed(local, deps.seed()),
    }
  }

  async function start() {
    stopped = false
    set({ phase: 'starting', error: null })
    const loaded = await deps.metaStore.load(deps.userId)
    if (!loaded.ok) return fail(loaded.error)
    meta = loaded.value
    set({
      conflicts: meta?.conflicts ?? [],
      lastSyncedAt: meta?.lastSyncedAt ?? null,
    })
    if (meta === null) {
      const pulled = await deps.repo.pull()
      if (!pulled.ok) return fail(pulled.error)
      set({
        phase: 'needs-setup',
        setup: await describeSetup('first-sign-in', pulled.value),
        pending: pendingCount(deps.getLocal(), null),
      })
      return
    }
    await syncNow()
  }

  async function syncNow() {
    if (stopped || !meta || status.phase === 'needs-setup') return
    if (busy) {
      again = true
      return
    }
    busy = true
    try {
      do {
        again = false
        await runOnce()
      } while (
        again &&
        !stopped &&
        (status.phase as SyncPhase) !== 'needs-setup'
      )
    } finally {
      busy = false
    }
  }

  async function runOnce() {
    if (!meta) return
    set({ phase: 'syncing', error: null })
    const pulled = await deps.repo.pull()
    if (!pulled.ok) return fail(pulled.error)
    const remote = pulled.value

    // A cloud that went empty while this device remembers syncing with it
    // would look like "everything was deleted". Never act on that silently.
    if (
      isEmptySummary(summarizeRemote(remote)) &&
      Object.keys(meta.base).some((k) => !k.startsWith('settings:'))
    ) {
      set({
        phase: 'needs-setup',
        setup: await describeSetup('cloud-reset', remote),
      })
      return
    }

    let working = meta
    const mutation: Mutation<SyncPlan> = (fresh) => {
      const now = deps.now()
      working = updateStamps(meta as SyncMeta, fresh, now)
      const result = planSync({ local: fresh, remote, meta: working, now })
      if (!result.ok) return err(result.error)
      const total = localEntries(fresh).size
      if (result.value.localDeletes > Math.max(5, total / 2)) {
        return err('TOO_MANY_REMOVALS')
      }
      // The same object back means "nothing to change": no write, no re-render.
      return ok({
        data: result.value.localChanged ? result.value.merged : fresh,
        value: result.value,
      })
    }
    const committed = await deps.commit(mutation)
    if (!committed.ok) {
      if (committed.error === 'TOO_MANY_REMOVALS') {
        set({
          phase: 'needs-setup',
          setup: await describeSetup('too-many-removals', remote),
        })
        return
      }
      return fail(committed.error)
    }
    const plan = committed.value

    const conflicts = [...working.conflicts, ...plan.conflicts]
    let next = baseFrom(working, plan.settled, [], plan.forget)
    next = { ...next, conflicts }

    let pushError: SyncError | null = null
    if (plan.push.upserts.length > 0 || plan.push.deletes.length > 0) {
      const pushed = await pushWithRetry(plan.push)
      const { upserted, deletedKeys } = appliedPushes(plan.push, pushed.applied)
      next = baseFrom(next, {}, upserted, deletedKeys)
      pushError = pushed.error
    }
    if (!pushError) next = { ...next, lastSyncedAt: deps.now() }
    await saveMeta(next)
    set({ conflicts: next.conflicts, lastSyncedAt: next.lastSyncedAt })
    if (pushError) return fail(pushError)
    retryIndex = 0
    set({ phase: 'synced', error: null })
    recount()
  }

  function backupError(message: string) {
    set({
      error: `${message} Nothing was changed.`,
      notice: null,
    })
  }

  async function finishSetup(base: Record<string, BaseEntry>, notice: string) {
    const next: SyncMeta = {
      ...emptyMeta(deps.userId),
      base,
      lastSyncedAt: deps.now(),
    }
    await saveMeta(next)
    retryIndex = 0
    set({
      phase: 'synced',
      setup: null,
      error: null,
      notice,
      lastSyncedAt: next.lastSyncedAt,
      conflicts: [],
    })
    recount()
  }

  /** Base entries for every record of `data` that the cloud holds as `remote`. */
  function settledFor(remote: RemoteSnapshot): Record<string, BaseEntry> {
    const out: Record<string, BaseEntry> = {}
    for (const [key, r] of remoteEntries(remote)) {
      out[key] = { hash: r.hash, remoteUpdatedAt: r.updatedAt }
    }
    return out
  }

  async function uploadLocal() {
    if (busy || status.phase !== 'needs-setup' || !status.setup) return
    busy = true
    try {
      const local = deps.getLocal()
      const parsed = parseSnagData(local)
      if (!parsed.ok)
        return backupError(`Your data failed its checks (${parsed.error}).`)
      // Re-read the cloud: only upload if that still replaces nothing.
      const pulled = await deps.repo.pull()
      if (!pulled.ok) return fail(pulled.error)
      const info = await describeSetup(status.setup.reason, pulled.value)
      if (!info.uploadIsSafe) {
        set({
          setup: info,
          error:
            'The cloud now holds data this device does not have. Choose again.',
        })
        return
      }
      const saved = await deps.downloadBackup(local, 'before-upload')
      if (!saved.ok) return backupError(saved.error)
      const plan = fullPush(local)
      const pushed = await pushWithRetry(plan)
      if (pushed.error) {
        // Local data was never touched. Some rows may already be in the cloud;
        // uploading again is safe (same ids, same content).
        set({
          error: `The upload did not finish: ${pushed.error.message} Your data on this device is unchanged. You can try again.`,
        })
        return
      }
      const { upserted } = appliedPushes(plan, pushed.applied)
      const base: Record<string, BaseEntry> = settledFor(pulled.value)
      for (const u of upserted) {
        if (u.updatedAt)
          base[u.key] = { hash: u.hash, remoteUpdatedAt: u.updatedAt }
      }
      await finishSetup(base, "This device's data is now in the cloud.")
    } finally {
      busy = false
    }
  }

  async function useCloud() {
    if (busy || status.phase !== 'needs-setup') return
    busy = true
    try {
      const startLocal = deps.getLocal()
      const startHash = hashRecord(startLocal)
      const saved = await deps.downloadBackup(startLocal, 'before-using-cloud')
      if (!saved.ok) return backupError(saved.error)
      const pulled = await deps.repo.pull()
      if (!pulled.ok) return fail(pulled.error)
      if (isEmptySummary(summarizeRemote(pulled.value))) {
        set({
          error:
            'The cloud is empty, so there is nothing to use. Nothing was changed.',
        })
        return
      }
      const cloudData = remoteToData(pulled.value, startLocal.settings)
      if (!cloudData.ok) {
        set({
          error: `The cloud data failed its checks (${cloudData.error}). Nothing was changed.`,
        })
        return
      }
      const mutation: Mutation<null> = (fresh) =>
        hashRecord(fresh) === startHash
          ? replaceAll(cloudData.value)(fresh, { clock: { nowIso: deps.now } })
          : err(
              'Your data changed while this was running. Nothing was replaced; try again.',
            )
      const committed = await deps.commit(mutation)
      if (!committed.ok) {
        set({ error: committed.error })
        return
      }
      await finishSetup(
        settledFor(pulled.value),
        "This device now has the cloud's data. A backup of what was here was downloaded.",
      )
    } finally {
      busy = false
    }
  }

  async function keepBoth() {
    if (busy || status.phase !== 'needs-setup') return
    busy = true
    try {
      const startLocal = deps.getLocal()
      const startHash = hashRecord(startLocal)
      const saved = await deps.downloadBackup(startLocal, 'before-keeping-both')
      if (!saved.ok) return backupError(saved.error)
      const pulled = await deps.repo.pull()
      if (!pulled.ok) return fail(pulled.error)
      const cloudData = remoteToData(pulled.value, startLocal.settings)
      if (!cloudData.ok) {
        set({
          error: `The cloud data failed its checks (${cloudData.error}). Nothing was changed.`,
        })
        return
      }
      const extra = remapForKeepBoth(startLocal, deps.newToken)
      const merged = concatData(cloudData.value, extra)
      const checked = parseSnagData(merged)
      if (!checked.ok) {
        set({
          error: `The combined data failed its checks (${checked.error}). Nothing was changed.`,
        })
        return
      }
      // Only the re-identified copies are written; the cloud's rows are not touched.
      const plan: PushPlan = {
        upserts: [...localEntries(extra).values()]
          .filter((e) => e.table !== 'settings')
          .map((e) => ({
            table: e.table,
            id: e.id,
            record: e.record,
            hash: e.hash,
          })),
        deletes: [],
      }
      const pushed = await pushWithRetry(plan)
      if (pushed.error) {
        set({
          error: `Keeping both did not finish: ${pushed.error.message} Your data on this device is unchanged.`,
        })
        return
      }
      const mutation: Mutation<null> = (fresh) =>
        hashRecord(fresh) === startHash
          ? replaceAll(checked.value)(fresh, { clock: { nowIso: deps.now } })
          : err(
              'Your data changed while this was running. Nothing was replaced; try again.',
            )
      const committed = await deps.commit(mutation)
      if (!committed.ok) {
        set({ error: committed.error })
        return
      }
      // Cloud copies of this device's lists now exist; settle everything.
      const base = settledFor(pulled.value)
      const { upserted } = appliedPushes(plan, pushed.applied)
      for (const u of upserted) {
        if (u.updatedAt)
          base[u.key] = { hash: u.hash, remoteUpdatedAt: u.updatedAt }
      }
      await finishSetup(
        base,
        'Both are kept: this device\'s lists were added next to the cloud\'s, marked "from this device".',
      )
    } finally {
      busy = false
    }
  }

  async function replaceCloud(typed: string) {
    if (busy || status.phase !== 'needs-setup') return
    if (typed.trim() !== REPLACE_PHRASE) {
      set({ error: `Type ${REPLACE_PHRASE} exactly to replace the cloud.` })
      return
    }
    busy = true
    try {
      const local = deps.getLocal()
      const parsed = parseSnagData(local)
      if (!parsed.ok)
        return backupError(`Your data failed its checks (${parsed.error}).`)
      const pulled = await deps.repo.pull()
      if (!pulled.ok) return fail(pulled.error)
      // Both sides are saved to files before anything is deleted.
      const cloudData = remoteToData(pulled.value, local.settings)
      if (!cloudData.ok) {
        set({
          error: `The cloud data could not be read to back it up (${cloudData.error}). Nothing was changed.`,
        })
        return
      }
      const cloudBackup = await deps.downloadBackup(
        cloudData.value,
        'cloud-before-replace',
      )
      if (!cloudBackup.ok) return backupError(cloudBackup.error)
      const localBackup = await deps.downloadBackup(
        local,
        'device-before-replace',
      )
      if (!localBackup.ok) return backupError(localBackup.error)

      const cleared = await deps.repo.deleteAll()
      if (!cleared.ok) {
        set({ error: `${cleared.error.message} The cloud was not changed.` })
        return
      }
      const plan = fullPush(local)
      const pushed = await pushWithRetry(plan)
      if (pushed.error) {
        set({
          error: `The cloud was cleared but the upload did not finish: ${pushed.error.message} Your data on this device is unchanged and the backups were downloaded. Upload again to finish.`,
          setup: await describeSetup(status.setup?.reason ?? 'first-sign-in', {
            ...pulled.value,
            lists: [],
            products: [],
            observations: [],
            priceChecks: [],
            purchases: [],
            tasks: [],
            settings: null,
          }),
        })
        return
      }
      const { upserted } = appliedPushes(plan, pushed.applied)
      const base: Record<string, BaseEntry> = {}
      for (const u of upserted) {
        if (u.updatedAt)
          base[u.key] = { hash: u.hash, remoteUpdatedAt: u.updatedAt }
      }
      await finishSetup(
        base,
        'The cloud now matches this device. Backups of both were downloaded.',
      )
    } finally {
      busy = false
    }
  }

  return {
    getStatus: () => status,
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    start,
    stop() {
      stopped = true
      cancelTimers()
      set({ phase: 'inactive' })
    },
    localChanged() {
      if (meta) {
        // Note when this device changed things, for "the later change wins".
        meta = updateStamps(meta, deps.getLocal(), deps.now())
        void deps.metaStore.save(meta)
      }
      if (stopped || !meta || status.phase === 'needs-setup') {
        recount()
        return
      }
      recount()
      if (debounceHandle !== null) clearTimer(debounceHandle)
      debounceHandle = setTimer(() => {
        debounceHandle = null
        void syncNow()
      }, DEBOUNCE_MS)
    },
    async syncNow() {
      retryIndex = 0
      await syncNow()
    },
    uploadLocal,
    useCloud,
    keepBoth,
    replaceCloud,
    async resetLinkage() {
      await deps.metaStore.clear(deps.userId)
      meta = null
      cancelTimers()
      await start()
    },
  }
}
