import { render } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { App } from '../../app/App'
import { createAppStore } from '../../app/appStore'
import { StorageProvider } from '../../app/StorageContext'
import { DataProvider } from '../../data/DataProvider'
import { ThemeProvider } from '../../features/settings/ThemeProvider'
import { createMemoryAdapter } from '../storage'
import type { StorageAdapter } from '../storage'

/** Renders the whole app at `path` against an in-memory (or supplied) store. */
export function renderApp(
  path = '/',
  adapter: StorageAdapter = createMemoryAdapter(),
) {
  const store = createAppStore(adapter)
  return {
    store,
    ...render(
      <StorageProvider store={store}>
        <ThemeProvider>
          <DataProvider>
            <MemoryRouter initialEntries={[path]}>
              <App />
            </MemoryRouter>
          </DataProvider>
        </ThemeProvider>
      </StorageProvider>,
    ),
  }
}
