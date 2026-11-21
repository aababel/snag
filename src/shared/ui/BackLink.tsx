import { ChevronLeft } from 'lucide-react'
import { Link } from 'react-router'

export function BackLink({ to, children }: { to: string; children: string }) {
  return (
    <Link
      to={to}
      className="-ml-2 mb-4 inline-flex min-h-touch max-w-full items-center gap-1 rounded-control px-2 text-sm text-muted hover:text-ink"
    >
      <ChevronLeft aria-hidden="true" size={18} />
      <span className="min-w-0 [overflow-wrap:anywhere]">{children}</span>
    </Link>
  )
}
