import { Route, Routes } from 'react-router'
import { CalendarPage } from '../features/calendar/CalendarPage'
import { DashboardPage } from '../features/dashboard/DashboardPage'
import { ListDetailPage } from '../features/lists/ListDetailPage'
import { ListsPage } from '../features/lists/ListsPage'
import { ProductDetailPage } from '../features/products/ProductDetailPage'
import { ProductFormPage } from '../features/products/ProductFormPage'
import { PurchasesPage } from '../features/purchases/PurchasesPage'
import { SettingsPage } from '../features/settings/SettingsPage'
import { EmptyState } from '../shared/ui/EmptyState'
import { PageHeader } from '../shared/ui/PageHeader'
import { Shell } from './Shell'

export function App() {
  return (
    <Routes>
      <Route element={<Shell />}>
        <Route index element={<DashboardPage />} />
        <Route path="lists" element={<ListsPage />} />
        <Route path="lists/:listId" element={<ListDetailPage />} />
        <Route
          path="lists/:listId/products/new"
          element={<ProductFormPage />}
        />
        <Route
          path="lists/:listId/products/:productId"
          element={<ProductDetailPage />}
        />
        <Route
          path="lists/:listId/products/:productId/edit"
          element={<ProductFormPage />}
        />
        <Route path="calendar" element={<CalendarPage />} />
        <Route path="purchases" element={<PurchasesPage />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route
          path="*"
          element={
            <>
              <PageHeader title="Page not found" />
              <EmptyState title="That page does not exist">
                Use the menu to head back to Home, Lists, or Purchases.
              </EmptyState>
            </>
          }
        />
      </Route>
    </Routes>
  )
}
