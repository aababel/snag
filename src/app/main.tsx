import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import './index.css'
import { DataProvider } from '../data/DataProvider'
import { ThemeProvider } from '../features/settings/ThemeProvider'
import { SyncProvider } from '../sync/SyncProvider'
import { createLocalStorageAdapter } from '../shared/storage'
import { App } from './App'
import { createAppStore } from './appStore'
import { StorageProvider } from './StorageContext'

const root = document.getElementById('root')
if (!root) throw new Error('Root element #root not found')

const store = createAppStore(createLocalStorageAdapter())

createRoot(root).render(
  <StrictMode>
    <StorageProvider store={store}>
      <ThemeProvider>
        <DataProvider>
          <SyncProvider>
            <BrowserRouter>
              <App />
            </BrowserRouter>
          </SyncProvider>
        </DataProvider>
      </ThemeProvider>
    </StorageProvider>
  </StrictMode>,
)
