import { createContext, useContext, type ReactNode } from 'react'
import type { VersionedStore } from '../shared/storage'

const StorageContext = createContext<VersionedStore | null>(null)

export function StorageProvider({
  store,
  children,
}: {
  store: VersionedStore
  children: ReactNode
}) {
  return <StorageContext value={store}>{children}</StorageContext>
}

export function useStore(): VersionedStore {
  const store = useContext(StorageContext)
  if (!store) throw new Error('useStore must be used inside StorageProvider')
  return store
}
