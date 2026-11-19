import type { ReactNode } from 'react'

export function EmptyState({
  title,
  children,
}: {
  title: string
  children?: ReactNode
}) {
  return (
    <section className="max-w-prose rounded-card border border-line bg-surface p-6">
      <h2 className="font-serif text-lg text-ink">{title}</h2>
      {children ? <div className="mt-2 text-muted">{children}</div> : null}
    </section>
  )
}
