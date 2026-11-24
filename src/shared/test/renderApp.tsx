import { render } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { App } from '../../app/App'
import { createAppStore } from '../../app/appStore'
import { StorageProvider } from '../../app/StorageContext'
import { DataProvider } from '../../data/DataProvider'
import { ThemeProvider } from '../../features/settings/ThemeProvider'
import { SyncProvider, type BackendLoader } from '../../sync/SyncProvider'
import { createMemoryAdapter } from '../storage'
import type { StorageAdapter } from '../storage'

/** Renders the whole app at `path` against an in-memory (or supplied) store. */
export function renderApp(
  path = '/',
  adapter: StorageAdapter = createMemoryAdapter(),
  /** A fake sync backend, or `null` (the default) for a local-only app. */
  loadBackend: BackendLoader | null = null,
) {
  const store = createAppStore(adapter)
  return {
    store,
    ...render(
      <StorageProvider store={store}>
        <ThemeProvider>
          <DataProvider>
            <SyncProvider
              loadBackend={loadBackend}
              metaAdapter={createMemoryAdapter()}
              downloadBackup={async () => ({ ok: true, value: undefined })}
            >
              <MemoryRouter initialEntries={[path]}>
                <App />
              </MemoryRouter>
            </SyncProvider>
          </DataProvider>
        </ThemeProvider>
      </StorageProvider>,
    ),
  }
}
