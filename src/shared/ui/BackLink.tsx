import { ChevronLeft } from 'lucide-react'
import { Link } from 'react-router'

export function BackLink({ to, children }: { to: string; children: string }) {
  return (
    <Link
      to={to}
      className="-ml-2 mb-4 inline-flex min-h-touch items-center gap-1 rounded-control px-2 text-sm text-muted hover:text-ink"
    >
      <ChevronLeft aria-hidden="true" size={18} />
      {children}
    </Link>
  )
}
