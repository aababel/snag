import {
  CalendarDays,
  House,
  ListChecks,
  Settings,
  Wallet,
  type LucideIcon,
} from 'lucide-react'

export interface NavItem {
  to: string
  label: string
  icon: LucideIcon
}

export const NAV_ITEMS: readonly NavItem[] = [
  { to: '/', label: 'Home', icon: House },
  { to: '/lists', label: 'Lists', icon: ListChecks },
  { to: '/calendar', label: 'Calendar', icon: CalendarDays },
  { to: '/purchases', label: 'Purchases', icon: Wallet },
  { to: '/settings', label: 'Settings', icon: Settings },
]
