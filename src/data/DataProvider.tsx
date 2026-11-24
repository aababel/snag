import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useStore } from '../app/StorageContext'
import { createSeedData, parseSnagData, type SnagData } from '../domain'
import { err, ok, type Result } from '../shared/storage/result'
import { namespacedKey, type StorageError } from '../shared/storage'
import { Button } from '../shared/ui/Button'
import type { Deps, Mutation } from './mutations'

export const DATA_KEY = 'data'
/** Where an unreadable value is kept before it is replaced. */
export const BACKUP_KEY = 'data.backup'

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string; canReset: boolean }
  | { status: 'ready'; data: SnagData }

interface DataContextValue {
  data: SnagData
  /** Applies a mutation, saves the result, and updates the screen if it saved. */
  commit: <T>(mutation: Mutation<T>) => Promise<Result<T, string>>
  /** Set when the last save failed; the screen still shows the saved data. */
  saveError: string | null
  /** Writes the same, already validated data, used after a failed save to retry. */
  dismissSaveError: () => void
}

const DataContext = createContext<DataContextValue | null>(null)

const realDeps: Deps = { clock: { nowIso: () => new Date().toISOString() } }

function describeStorageError(error: StorageError): string {
  switch (error.kind) {
    case 'quota-exceeded':
      return 'Your browser storage is full, so this change was not saved. Free up space, or export your data and clear old site data.'
    case 'unavailable':
      return "This browser isn't letting Snag save anything (private browsing can cause this). Your change was not saved."
    case 'unsupported-version':
      return 'Your saved data was made by a newer version of Snag. Update the app before changing it.'
    case 'corrupt-json':
    case 'invalid-envelope':
      return 'Your saved data is damaged and could not be read.'
    case 'validation-failed':
      return `Your saved data did not pass checks: ${error.message}`
    case 'migration-failed':
      return `Your saved data could not be upgraded: ${error.message}`
    case 'serialization-failed':
      return `Your data could not be saved: ${error.message}`
  }
}

export function DataProvider({ children }: { children: ReactNode }) {
  const store = useStore()
  const [state, setState] = useState<LoadState>({ status: 'loading' })
  const [saveError, setSaveError] = useState<string | null>(null)
  const dataRef = useRef<SnagData | null>(null)
  const queue = useRef<Promise<unknown>>(Promise.resolve())
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    void (async () => {
      const read = await store.read(DATA_KEY, parseSnagData)
      if (cancelled) return
      if (!read.ok) {
        setState({
          status: 'error',
          message: describeStorageError(read.error),
          // Never offer to overwrite data we could not read because the browser
          // refused access (it may be fine) or because a newer Snag wrote it
          // (this version cannot judge it, and replacing it would destroy it).
          canReset:
            read.error.kind !== 'unavailable' &&
            read.error.kind !== 'unsupported-version',
        })
        return
      }
      if (read.value !== null) {
        dataRef.current = read.value
        setState({ status: 'ready', data: read.value })
        return
      }
      // First run: start with the Christmas 2026 planning data.
      const seeded = createSeedData(realDeps.clock)
      const written = await store.write(DATA_KEY, seeded)
      if (cancelled) return
      if (!written.ok) setSaveError(describeStorageError(written.error))
      dataRef.current = seeded
      setState({ status: 'ready', data: seeded })
    })()
    return () => {
      cancelled = true
    }
  }, [store, attempt])

  // Every change runs through one queue and starts from what is stored right
  // now, not from this tab's snapshot, so another tab's changes are never
  // overwritten. (A write from another tab can still land between our read and
  // our write; localStorage has no compare-and-swap. That window is a few
  // microtasks wide and is accepted for a single-user app.)
  const enqueue = useCallback(<T,>(task: () => Promise<T>): Promise<T> => {
    const result = queue.current.then(task)
    queue.current = result.catch(() => undefined)
    return result
  }, [])

  const commit = useCallback(
    <T,>(mutation: Mutation<T>): Promise<Result<T, string>> =>
      enqueue(async (): Promise<Result<T, string>> => {
        if (!dataRef.current) return err('Your data is still loading.')
        const fresh = await store.read(DATA_KEY, parseSnagData)
        if (!fresh.ok) {
          const message = describeStorageError(fresh.error)
          setSaveError(message)
          return err(message)
        }
        if (fresh.value === null) {
          return err(
            'Your saved data is missing. Reload the page; nothing was changed.',
          )
        }
        const applied = mutation(fresh.value, realDeps)
        if (!applied.ok) return err(applied.error)
        // The very same object back means "nothing to change" (sync uses this
        // when the cloud and this device already agree): no write, no re-render.
        if (applied.value.data === fresh.value) return ok(applied.value.value)
        const written = await store.write(DATA_KEY, applied.value.data)
        if (!written.ok) {
          const message = describeStorageError(written.error)
          setSaveError(message)
          return err(message)
        }
        setSaveError(null)
        dataRef.current = applied.value.data
        setState({ status: 'ready', data: applied.value.data })
        return ok(applied.value.value)
      }),
    [store, enqueue],
  )

  // Picks up changes made by another tab or window.
  const refresh = useCallback(
    () =>
      enqueue(async () => {
        if (!dataRef.current) return
        const read = await store.read(DATA_KEY, parseSnagData)
        if (!read.ok) {
          setSaveError(
            `Another tab changed your data, but it could not be read here. ${describeStorageError(read.error)}`,
          )
          return
        }
        if (read.value === null) return
        if (JSON.stringify(read.value) === JSON.stringify(dataRef.current)) {
          return
        }
        dataRef.current = read.value
        setState({ status: 'ready', data: read.value })
      }),
    [store, enqueue],
  )

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      // A null key means the whole storage area was cleared.
      if (event.key === null || event.key === namespacedKey(DATA_KEY)) {
        void refresh()
      }
    }
    // The storage event is the prompt path; focus and visibility cover tabs
    // that were suspended (iOS especially) and missed it.
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refresh()
    }
    const onFocus = () => void refresh()
    window.addEventListener('storage', onStorage)
    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.removeEventListener('storage', onStorage)
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [refresh])

  const resetToSeed = useCallback(async () => {
    // Keep the unreadable value so it can be recovered; no backup, no reset.
    const backedUp = await store.copyRaw(DATA_KEY, BACKUP_KEY)
    if (!backedUp.ok) {
      setState({
        status: 'error',
        message: `Your damaged data could not be backed up first, so nothing was replaced. ${describeStorageError(backedUp.error)}`,
        canReset: false,
      })
      return
    }
    const seeded = createSeedData(realDeps.clock)
    const written = await store.write(DATA_KEY, seeded)
    if (!written.ok) {
      setState({
        status: 'error',
        message: describeStorageError(written.error),
        canReset: false,
      })
      return
    }
    dataRef.current = seeded
    setState({ status: 'ready', data: seeded })
  }, [store])

  const value = useMemo<DataContextValue | null>(
    () =>
      state.status === 'ready'
        ? {
            data: state.data,
            commit,
            saveError,
            dismissSaveError: () => setSaveError(null),
          }
        : null,
    [state, commit, saveError],
  )

  if (state.status === 'loading') {
    return (
      <p role="status" className="px-safe-gutter pt-safe text-muted">
        Loading your lists…
      </p>
    )
  }
  if (state.status === 'error') {
    return (
      <main className="px-safe-gutter pt-safe mx-auto max-w-prose">
        <h1 className="font-serif text-2xl text-ink">
          We couldn&apos;t open your data
        </h1>
        <p role="alert" className="mt-3 text-muted">
          {state.message}
        </p>
        <p className="mt-3 text-muted">
          Nothing has been changed. Try again, and if it keeps happening, your
          saved data is still in this browser until you replace it.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Button onClick={() => setAttempt((n) => n + 1)}>Try again</Button>
          {state.canReset ? (
            <ResetButton onConfirm={() => void resetToSeed()} />
          ) : null}
        </div>
      </main>
    )
  }
  return <DataContext value={value}>{children}</DataContext>
}

function ResetButton({ onConfirm }: { onConfirm: () => void }) {
  const [confirming, setConfirming] = useState(false)
  if (!confirming) {
    return (
      <Button variant="secondary" onClick={() => setConfirming(true)}>
        Start over with sample data
      </Button>
    )
  }
  return (
    <span className="flex flex-wrap items-center gap-3">
      <span className="text-sm text-muted">
        This replaces the unreadable data with sample data. A copy of it is kept
        in this browser first, under snag:data.backup.
      </span>
      <Button variant="danger" onClick={onConfirm}>
        Replace it
      </Button>
      <Button variant="secondary" onClick={() => setConfirming(false)}>
        Cancel
      </Button>
    </span>
  )
}

export function useData(): DataContextValue {
  const value = useContext(DataContext)
  if (!value) throw new Error('useData must be used inside DataProvider')
  return value
}
