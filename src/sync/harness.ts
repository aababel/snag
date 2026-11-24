import type { Mutation } from '../data/mutations'
import { createSeedData, type SnagData } from '../domain'
import { createMemoryAdapter } from '../shared/storage'
import { err, ok } from '../shared/storage/result'
import { counterTokens, fixedClock } from '../shared/test/factories'
import { createMemoryCloud } from './cloud'
import { createSyncEngine, type EngineDeps } from './engine'
import { createMetaStore } from './meta'
import { fullPush, localEntries } from './plan'

/**
 * A device for tests: local data in memory, committed to through the same
 * mutation shape the app uses, a memory cloud, memory sync notes, and a list of
 * the backups it "downloaded".
 */
export function createDevice(
  options: {
    local?: SnagData
    cloud?: ReturnType<typeof createMemoryCloud>
    userId?: string
    clock?: { t: number }
    failBackup?: boolean
  } = {},
) {
  const clock = options.clock ?? { t: Date.parse('2026-11-23T12:00:00.000Z') }
  const now = () => new Date(clock.t).toISOString()
  const cloud = options.cloud ?? createMemoryCloud({ now })
  let local = options.local ?? createSeedData(fixedClock)
  const adapter = createMemoryAdapter()
  const metaStore = createMetaStore(adapter)
  const downloads: { label: string; data: SnagData }[] = []
  const commits: string[] = []
  const token = counterTokens()
  const timers: { fn: () => void; ms: number }[] = []

  const deps: EngineDeps = {
    repo: cloud.repo,
    metaStore,
    userId: options.userId ?? 'user-1',
    getLocal: () => local,
    commit: async <T>(mutation: Mutation<T>) => {
      const result = mutation(local, { clock: { nowIso: now } })
      if (!result.ok) return err(result.error)
      if (result.value.data !== local) {
        local = result.value.data
        commits.push('write')
      }
      return ok(result.value.value)
    },
    downloadBackup: async (data, label) => {
      if (options.failBackup) return err('The backup could not be saved.')
      downloads.push({ label, data })
      return ok(undefined)
    },
    seed: () => createSeedData(fixedClock),
    newToken: () => `n${token()}`,
    now,
    setTimer: (fn, ms) => {
      timers.push({ fn, ms })
      return timers.length
    },
    clearTimer: () => {},
  }
  const engine = createSyncEngine(deps)
  return {
    engine,
    cloud,
    metaStore,
    downloads,
    commits,
    timers,
    clock,
    getLocal: () => local,
    /** An edit made on this device (what a mutation would produce). */
    edit(change: (data: SnagData) => SnagData) {
      local = change(local)
      engine.localChanged()
    },
    setLocal(next: SnagData) {
      local = next
    },
    /** Puts `data` in the cloud as if another device had uploaded it. */
    seedCloud(data: SnagData) {
      for (const e of localEntries(data).values()) {
        cloud.setRecord(e.table, e.id, e.record)
      }
      void fullPush
    },
    tick(ms = 1000) {
      clock.t += ms
    },
  }
}

export type Device = ReturnType<typeof createDevice>
