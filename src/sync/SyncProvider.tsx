import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react'
import { useData } from '../data/DataProvider'
import { createSeedData, type SnagData } from '../domain'
import { createExport, exportFilename } from '../features/settings/backup'
import { toIsoDate } from '../domain/dates'
import {
  createLocalStorageAdapter,
  type StorageAdapter,
} from '../shared/storage'
import { err, ok, type Result } from '../shared/storage/result'
import { createAuthApi, type AuthApi, type AuthUser } from './auth'
import { createSupabaseRepository, type CloudRepository } from './cloud'
import { createSyncEngine, type SyncEngine, type SyncStatus } from './engine'
import { createMetaStore } from './meta'
import { getSupabaseClient, readSupabaseConfig } from './supabaseClient'

/**
 * Wires sign-in and sync into the app. With no Supabase settings, nothing
 * here runs: Snag is exactly the local-only app it was. Signed out, local use is
 * unchanged. Signed in, an engine keeps this device and the cloud in step and
 * reports honestly (see `engine.ts`).
 */

export interface SyncBackend {
  auth: AuthApi
  repoFor(userId: string): CloudRepository
}
export type BackendLoader = () => Promise<SyncBackend>

/** The real backend, loaded only when the environment has Supabase settings. */
function defaultLoader(): BackendLoader | null {
  const config = readSupabaseConfig()
  if (!config) return null
  return async () => {
    const client = await getSupabaseClient(config)
    return {
      auth: createAuthApi(client),
      repoFor: (userId) => createSupabaseRepository(client, userId),
    }
  }
}

const INACTIVE: SyncStatus = {
  phase: 'inactive',
  pending: 0,
  lastSyncedAt: null,
  error: null,
  setup: null,
  conflicts: [],
  notice: null,
}

export interface SyncContextValue {
  /** False when this build has no Supabase settings: local-only. */
  configured: boolean
  auth: 'loading' | 'signed-out' | 'signed-in' | 'unavailable'
  user: AuthUser | null
  status: SyncStatus
  engine: SyncEngine | null
  sendLink(email: string): Promise<Result<void, string>>
  verifyCode(email: string, code: string): Promise<Result<void, string>>
  signOut(): Promise<Result<void, string>>
}

const SyncContext = createContext<SyncContextValue | null>(null)

const DOWNLOAD_SETTLE_MS = 1200

/** Saves a JSON copy of `data` as a file download. */
export function downloadBackupFile(
  data: SnagData,
  label: string,
): Promise<Result<void, string>> {
  try {
    const now = new Date()
    const text = createExport(data, now.toISOString())
    const url = URL.createObjectURL(
      new Blob([text], { type: 'application/json' }),
    )
    const link = document.createElement('a')
    link.href = url
    link.download = exportFilename(`${label}-${toIsoDate(now)}`)
    document.body.append(link)
    link.click()
    link.remove()
    // Revoking at once can cancel the download in some browsers.
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
    // iPhone Safari cancels a request that starts while a download is being
    // handed off, so give the download a moment before the upload begins.
    return new Promise((resolve) =>
      setTimeout(() => resolve(ok(undefined)), DOWNLOAD_SETTLE_MS),
    )
  } catch {
    return Promise.resolve(
      err('The backup file could not be saved by this browser.'),
    )
  }
}

export function SyncProvider({
  children,
  loadBackend,
  metaAdapter,
  downloadBackup = downloadBackupFile,
}: {
  children: ReactNode
  /** Tests pass a fake; leave out for the real one; `null` forces local-only. */
  loadBackend?: BackendLoader | null
  metaAdapter?: StorageAdapter
  downloadBackup?: typeof downloadBackupFile
}) {
  const { data, commit } = useData()
  const loader = useMemo(
    () => (loadBackend === undefined ? defaultLoader() : loadBackend),
    [loadBackend],
  )
  const configured = loader !== null

  const [backend, setBackend] = useState<SyncBackend | null>(null)
  const [auth, setAuth] = useState<SyncContextValue['auth']>(
    configured ? 'loading' : 'signed-out',
  )
  const [user, setUser] = useState<AuthUser | null>(null)
  // The engine reads the latest data and commit without being rebuilt for them.
  const dataRef = useRef(data)
  const commitRef = useRef(commit)
  useEffect(() => {
    dataRef.current = data
    commitRef.current = commit
  })
  const adapter = useMemo(
    () => metaAdapter ?? createLocalStorageAdapter(),
    [metaAdapter],
  )

  // Load the library and watch the session.
  useEffect(() => {
    if (!loader) return
    let cancelled = false
    let off: (() => void) | undefined
    void loader().then(
      async (loaded) => {
        if (cancelled) return
        setBackend(loaded)
        const current = await loaded.auth.getUser()
        if (cancelled) return
        setUser(current)
        setAuth(current ? 'signed-in' : 'signed-out')
        off = loaded.auth.onChange((next) => {
          setUser((prev) => (prev?.id === next?.id ? prev : next))
          setAuth(next ? 'signed-in' : 'signed-out')
        })
      },
      () => {
        if (!cancelled) setAuth('unavailable')
      },
    )
    return () => {
      cancelled = true
      off?.()
    }
  }, [loader])

  // One engine per signed-in account.
  const userId = user?.id ?? null
  const engine = useMemo<SyncEngine | null>(() => {
    if (!backend || !userId) return null
    // The refs are only read later, when the engine calls these, never during render.
    /* eslint-disable react-hooks/refs */
    return createSyncEngine({
      repo: backend.repoFor(userId),
      metaStore: createMetaStore(adapter),
      userId,
      getLocal: () => dataRef.current,
      commit: (mutation) => commitRef.current(mutation),
      downloadBackup,
      seed: () => createSeedData({ nowIso: () => new Date().toISOString() }),
      newToken: () => crypto.randomUUID(),
      now: () => new Date().toISOString(),
    })
    /* eslint-enable react-hooks/refs */
  }, [backend, userId, adapter, downloadBackup])
  const status = useSyncExternalStore(
    useCallback(
      (listener: () => void) => engine?.subscribe(listener) ?? (() => {}),
      [engine],
    ),
    () => engine?.getStatus() ?? INACTIVE,
  )
  useEffect(() => {
    if (!engine) return
    void engine.start()
    return () => engine.stop()
  }, [engine])

  // Tell the engine about local changes (it syncs shortly after).
  const first = useRef(true)
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    engine?.localChanged()
  }, [data, engine])

  // Catch up when the app comes back or the network does.
  useEffect(() => {
    if (!engine) return
    const sync = () => void engine.syncNow()
    const onVisible = () => {
      if (document.visibilityState === 'visible') sync()
    }
    window.addEventListener('online', sync)
    window.addEventListener('focus', sync)
    document.addEventListener('visibilitychange', onVisible)
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') sync()
    }, 120_000)
    return () => {
      window.removeEventListener('online', sync)
      window.removeEventListener('focus', sync)
      document.removeEventListener('visibilitychange', onVisible)
      clearInterval(timer)
    }
  }, [engine])

  const unavailable = (): Result<void, string> =>
    err('Sync is not available right now.')
  const sendLink = useCallback(
    (email: string) =>
      backend?.auth.sendLink(email) ?? Promise.resolve(unavailable()),
    [backend],
  )
  const verifyCode = useCallback(
    (email: string, code: string) =>
      backend?.auth.verifyCode(email, code) ?? Promise.resolve(unavailable()),
    [backend],
  )
  const signOut = useCallback(
    () => backend?.auth.signOut() ?? Promise.resolve(unavailable()),
    [backend],
  )

  const value = useMemo<SyncContextValue>(
    () => ({
      configured,
      auth,
      user,
      status,
      engine,
      sendLink,
      verifyCode,
      signOut,
    }),
    [configured, auth, user, status, engine, sendLink, verifyCode, signOut],
  )
  return <SyncContext value={value}>{children}</SyncContext>
}

export function useSync(): SyncContextValue {
  const value = useContext(SyncContext)
  if (!value) throw new Error('useSync must be used inside SyncProvider')
  return value
}
