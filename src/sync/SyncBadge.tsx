import { AlertCircle, Cloud, CloudOff, Loader2 } from 'lucide-react'
import { Link } from 'react-router'
import { useSync } from './SyncProvider'
import { describeSync } from './SyncStatusText'

/**
 * A small status line at the top of every page: where your data is right now.
 * Shown only when this build can sync at all; a local-only build looks exactly
 * as it always did.
 */
export function SyncBadge() {
  const { configured, auth, status } = useSync()
  if (!configured) return null
  const line = describeSync(auth, status)
  const Icon = line.busy
    ? Loader2
    : line.tone === 'warn'
      ? status.phase === 'offline'
        ? CloudOff
        : AlertCircle
      : Cloud
  return (
    <div role="status" className="mb-4 flex justify-end">
      <Link
        to="/settings#sync"
        className="inline-flex min-h-touch items-center gap-2 rounded-control px-2 text-sm text-muted underline-offset-4 hover:text-ink hover:underline"
      >
        <Icon
          aria-hidden="true"
          size={16}
          className={line.busy ? 'motion-safe:animate-spin' : undefined}
        />
        <span>{line.label}</span>
      </Link>
    </div>
  )
}
