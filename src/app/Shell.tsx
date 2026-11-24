import { NavLink, Outlet } from 'react-router'
import { SyncBadge } from '../sync/SyncBadge'
import { useSaveFoundImages } from '../features/products/useAutoImages'
import { NAV_ITEMS } from './nav'

const sidebarLink =
  'flex min-h-touch items-center gap-3 rounded-control px-3 text-sm transition-colors'

export function Shell() {
  useSaveFoundImages()
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[var(--spacing-sidebar)_1fr]">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:z-20 focus:m-2 focus:rounded-control focus:bg-accent focus:px-4 focus:py-2 focus:text-on-accent"
      >
        Skip to content
      </a>

      <aside className="hidden border-r border-line bg-surface lg:block">
        <div className="sticky top-0 flex h-dvh flex-col px-4 pt-8 pb-6">
          <p className="px-3 font-serif text-xl text-ink">Snag</p>
          <p className="mt-1 px-3 text-xs text-muted">Know when to snag it.</p>
          <nav aria-label="Main" className="mt-8 flex flex-col gap-1">
            {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                end={to === '/'}
                className={({ isActive }) =>
                  `${sidebarLink} ${isActive ? 'bg-paper font-medium text-accent' : 'text-ink hover:bg-paper'}`
                }
              >
                <Icon aria-hidden="true" size={20} />
                {label}
              </NavLink>
            ))}
          </nav>
        </div>
      </aside>

      <main
        id="main"
        className="px-safe-gutter pt-safe pb-safe-tabbar lg:px-8 lg:pt-10 lg:pb-12"
      >
        <div className="mx-auto max-w-page">
          <SyncBadge />
          <Outlet />
        </div>
      </main>

      <nav
        aria-label="Main"
        className="pb-safe fixed inset-x-0 bottom-0 z-10 border-t border-line bg-surface lg:hidden"
      >
        <ul className="mx-auto flex max-w-prose">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <li key={to} className="flex-1">
              <NavLink
                to={to}
                end={to === '/'}
                className={({ isActive }) =>
                  `flex h-tabbar min-w-touch flex-col items-center justify-center gap-0.5 text-xs transition-colors ${isActive ? 'font-medium text-accent' : 'text-muted'}`
                }
              >
                <Icon aria-hidden="true" size={22} />
                {label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  )
}
