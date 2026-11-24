import type { SyncStatus } from './engine'
import type { SyncContextValue } from './SyncProvider'

export type Tone = 'quiet' | 'ok' | 'warn'

export interface StatusLine {
  /** Short text for the badge. */
  label: string
  tone: Tone
  /** Whether it is busy (for a spinner). */
  busy: boolean
}

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many)

/**
 * One honest line for the current state. "Up to date" only ever appears when
 * the last sync finished and nothing is waiting; it never appears while a
 * change is still on this device only.
 */
export function describeSync(
  auth: SyncContextValue['auth'],
  status: SyncStatus,
): StatusLine {
  if (auth === 'loading')
    return { label: 'Checking sign-in…', tone: 'quiet', busy: true }
  if (auth === 'unavailable') {
    return {
      label: 'Sync unavailable · saved on this device',
      tone: 'warn',
      busy: false,
    }
  }
  if (auth === 'signed-out') {
    return {
      label: 'Saved on this device only · sign in to sync',
      tone: 'quiet',
      busy: false,
    }
  }
  const waiting =
    status.pending > 0
      ? `${status.pending} ${plural(status.pending, 'change', 'changes')} waiting`
      : null
  switch (status.phase) {
    case 'inactive':
    case 'starting':
      return { label: 'Connecting…', tone: 'quiet', busy: true }
    case 'needs-setup':
      return { label: 'Finish setting up sync', tone: 'warn', busy: false }
    case 'syncing':
      return { label: 'Syncing…', tone: 'quiet', busy: true }
    case 'offline':
      return {
        label: `Offline · saved on this device${waiting ? `, ${waiting}` : ''}`,
        tone: 'warn',
        busy: false,
      }
    case 'error':
      return {
        label: `Sync problem · saved on this device${waiting ? `, ${waiting}` : ''}`,
        tone: 'warn',
        busy: false,
      }
    case 'synced':
      return status.pending > 0
        ? {
            label: `Saved on this device · ${waiting}`,
            tone: 'quiet',
            busy: false,
          }
        : { label: 'Up to date', tone: 'ok', busy: false }
  }
}
