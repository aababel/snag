import { useState, type FormEvent } from 'react'
import { Button } from '../shared/ui/Button'
import { ConfirmButton } from '../shared/ui/ConfirmButton'
import { TextField } from '../shared/ui/Field'
import { SetupPanel } from './SetupPanel'
import { useSync } from './SyncProvider'
import { describeSync } from './SyncStatusText'

const when = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium',
  timeStyle: 'short',
})

/** Settings: sign in, see where your data is, sign out. */
export function SyncSection() {
  const {
    configured,
    auth,
    user,
    status,
    engine,
    sendLink,
    verifyCode,
    signOut,
  } = useSync()
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function onSend(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    const result = await sendLink(email)
    setBusy(false)
    if (!result.ok) {
      setError(result.error)
      return
    }
    setSent(true)
    setMessage(
      `We sent a sign-in link to ${email.trim()}. Open it on this device, or type the code from the email below.`,
    )
  }

  async function onCode(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    const result = await verifyCode(email, code)
    setBusy(false)
    if (!result.ok) setError(result.error)
  }

  const line = describeSync(auth, status)

  return (
    <section
      id="sync"
      aria-labelledby="sync-heading"
      className="mb-10 max-w-prose"
    >
      <h2 id="sync-heading" className="font-serif text-lg text-ink">
        Sync across devices
      </h2>

      {!configured ? (
        <p className="mt-2 text-sm text-muted">
          Sync is not set up in this version of Snag. Everything is saved on
          this device only. Use Export below to keep a backup.
        </p>
      ) : auth === 'loading' ? (
        <p role="status" className="mt-2 text-sm text-muted">
          Checking sign-in…
        </p>
      ) : auth === 'unavailable' ? (
        <p role="alert" className="mt-2 text-sm text-wait-fg">
          Sync could not be loaded. Everything is still saved on this device.
        </p>
      ) : auth === 'signed-out' ? (
        <>
          <p className="mt-2 text-sm text-muted">
            Everything is saved on this device. Sign in to keep a copy in the
            cloud and use Snag on your phone and computer. Your data on this
            device is never deleted or replaced without asking you first.
          </p>
          <form
            onSubmit={onSend}
            noValidate
            className="mt-4 grid max-w-sm gap-3"
          >
            <TextField
              label="Email"
              type="email"
              autoComplete="email"
              inputMode="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <div>
              <Button type="submit" disabled={busy || email.trim() === ''}>
                {busy && !sent
                  ? 'Sending…'
                  : sent
                    ? 'Send it again'
                    : 'Email me a sign-in link'}
              </Button>
            </div>
          </form>
          {message ? (
            <p role="status" className="mt-3 text-sm text-buy-fg">
              {message}
            </p>
          ) : null}
          {sent ? (
            <form
              onSubmit={onCode}
              noValidate
              className="mt-4 grid max-w-sm gap-3"
            >
              <TextField
                label="Code from the email"
                hint="Only if the link opens in the wrong place"
                inputMode="numeric"
                autoComplete="one-time-code"
                value={code}
                onChange={(e) => setCode(e.target.value)}
              />
              <div>
                <Button
                  type="submit"
                  variant="secondary"
                  disabled={busy || code.trim() === ''}
                >
                  Sign in with the code
                </Button>
              </div>
            </form>
          ) : null}
          {error ? (
            <p role="alert" className="mt-3 text-sm text-wait-fg">
              {error}
            </p>
          ) : null}
        </>
      ) : (
        <>
          <p className="mt-2 text-sm text-ink">
            Signed in{user?.email ? ` as ${user.email}` : ''}.
          </p>
          <p role="status" className="mt-1 text-sm text-muted">
            {line.label}
            {status.phase === 'synced' && status.lastSyncedAt
              ? `. Last synced ${when.format(new Date(status.lastSyncedAt))}.`
              : ''}
          </p>

          {status.phase === 'needs-setup' && status.setup ? (
            <SetupPanel setup={status.setup} />
          ) : null}

          {status.error && status.phase !== 'needs-setup' ? (
            <p role="alert" className="mt-3 text-sm text-wait-fg">
              {status.error} Your changes are safe on this device and will be
              sent when sync works again.
            </p>
          ) : null}
          {status.notice ? (
            <p role="status" className="mt-3 text-sm text-buy-fg">
              {status.notice}
            </p>
          ) : null}

          {status.conflicts.length > 0 ? (
            <div className="mt-4">
              <h3 className="text-sm font-medium text-ink">
                Changes that clashed ({status.conflicts.length})
              </h3>
              <p className="mt-1 text-sm text-muted">
                The same thing was changed on two devices. Snag kept the later
                change and remembers the other.
              </p>
              <ul className="mt-2 list-disc pl-5 text-sm text-muted">
                {status.conflicts.slice(-5).map((c) => (
                  <li key={`${c.key}-${c.at}`}>{c.summary}</li>
                ))}
              </ul>
            </div>
          ) : null}

          <div className="mt-4 flex flex-wrap gap-3">
            {status.phase !== 'needs-setup' ? (
              <Button
                variant="secondary"
                onClick={() => void engine?.syncNow()}
                disabled={status.phase === 'syncing'}
              >
                {status.phase === 'error' || status.phase === 'offline'
                  ? 'Retry now'
                  : 'Sync now'}
              </Button>
            ) : null}
            <ConfirmButton
              label="Sign out"
              question="Sign out on this device? Your data stays here and nothing is deleted."
              confirmLabel="Sign out"
              onConfirm={() => void signOut()}
            />
          </div>

          {status.phase !== 'needs-setup' ? (
            <details className="mt-6 text-sm">
              <summary className="min-h-touch cursor-pointer py-2 text-muted">
                Trouble syncing?
              </summary>
              <p className="text-muted">
                This makes Snag forget how this device last synced, so it asks
                again how to combine this device and the cloud. Nothing is
                deleted.
              </p>
              <div className="mt-3">
                <ConfirmButton
                  label="Ask me again"
                  question="Ask how to combine this device and the cloud again?"
                  confirmLabel="Ask me again"
                  onConfirm={() => void engine?.resetLinkage()}
                />
              </div>
            </details>
          ) : null}
        </>
      )}
    </section>
  )
}
