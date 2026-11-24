import { useId, useState } from 'react'
import { Button } from '../shared/ui/Button'
import { TextField } from '../shared/ui/Field'
import { REPLACE_PHRASE, type SetupInfo } from './engine'
import type { Summary } from './plan'
import { useSync } from './SyncProvider'

type Choice = 'keep-both' | 'use-cloud' | 'replace-cloud'

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many)

function SummaryLine({ summary }: { summary: Summary }) {
  return (
    <>
      {summary.lists} {plural(summary.lists, 'list', 'lists')}, {summary.items}{' '}
      {plural(summary.items, 'item', 'items')}, {summary.purchases}{' '}
      {plural(summary.purchases, 'purchase', 'purchases')},{' '}
      {summary.observations} {plural(summary.observations, 'price', 'prices')},{' '}
      {summary.tasks} {plural(summary.tasks, 'task', 'tasks')}
    </>
  )
}

const REASONS: Record<SetupInfo['reason'], string> = {
  'first-sign-in':
    'This is the first time this device is syncing with this account, so Snag will not combine anything until you say how.',
  'cloud-reset':
    'The cloud copy is empty, but this device remembers syncing with it. Snag will not delete anything on this device because of that.',
  'too-many-removals':
    'The cloud wants to remove a large part of what is on this device. Snag stopped and changed nothing.',
}

/**
 * The one-time choice for combining this device with the cloud. Nothing is
 * written anywhere until a button here is pressed; a backup file is saved
 * before any write; the default is always the choice that destroys nothing.
 */
export function SetupPanel({ setup }: { setup: SetupInfo }) {
  const { engine, status } = useSync()
  const [busy, setBusy] = useState(false)
  const [typed, setTyped] = useState('')
  const groupId = useId()
  const safeDefault: Choice = setup.localIsSampleOnly
    ? 'use-cloud'
    : 'keep-both'
  const [choice, setChoice] = useState<Choice>(safeDefault)
  if (!engine) return null

  async function run(action: () => Promise<void>) {
    setBusy(true)
    try {
      await action()
    } finally {
      setBusy(false)
    }
  }

  const summaries = (
    <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
      <div className="rounded-card border border-line bg-surface p-3">
        <dt className="font-medium text-ink">This device</dt>
        <dd className="mt-1 text-muted">
          <SummaryLine summary={setup.local} />
          {setup.localIsSampleOnly ? (
            <span className="mt-1 block">Only the sample data, unchanged.</span>
          ) : null}
        </dd>
      </div>
      <div className="rounded-card border border-line bg-surface p-3">
        <dt className="font-medium text-ink">The cloud</dt>
        <dd className="mt-1 text-muted">
          {setup.cloudEmpty ? 'Empty' : <SummaryLine summary={setup.cloud} />}
        </dd>
      </div>
    </dl>
  )

  const error = status.error ? (
    <p role="alert" className="mt-3 text-sm text-wait-fg">
      {status.error}
    </p>
  ) : null

  if (setup.uploadIsSafe) {
    return (
      <div className="mt-4 rounded-card border border-line-strong bg-paper p-4">
        <h3 className="font-serif text-lg text-ink">
          Upload this device&apos;s data
        </h3>
        <p className="mt-1 text-sm text-muted">{REASONS[setup.reason]}</p>
        {summaries}
        <p className="mt-3 text-sm text-muted">
          A backup file of this device&apos;s data downloads first. Nothing on
          this device is changed or deleted, and the cloud has nothing that
          would be replaced.
        </p>
        {error}
        <div className="mt-4">
          <Button
            disabled={busy}
            onClick={() => void run(() => engine.uploadLocal())}
          >
            {busy ? 'Uploading…' : 'Upload this device’s data'}
          </Button>
        </div>
      </div>
    )
  }

  const options: { value: Choice; title: string; body: string }[] = [
    {
      value: 'keep-both',
      title: 'Keep both (nothing is lost)',
      body: 'This device’s lists are added next to the ones in the cloud, marked “from this device”. You can delete the extras later.',
    },
    {
      value: 'use-cloud',
      title: 'Use the cloud’s data on this device',
      body: 'This device’s current data is replaced. A backup file of it downloads first.',
    },
    {
      value: 'replace-cloud',
      title: 'Replace the cloud with this device’s data',
      body: 'Everything in the cloud is deleted and replaced. Backup files of both sides download first, and you must type a phrase to confirm.',
    },
  ]
  const needsPhrase = choice === 'replace-cloud'
  const ready = !needsPhrase || typed.trim() === REPLACE_PHRASE

  return (
    <div className="mt-4 rounded-card border border-line-strong bg-paper p-4">
      <h3 className="font-serif text-lg text-ink">
        Choose how to combine this device and the cloud
      </h3>
      <p className="mt-1 text-sm text-muted">{REASONS[setup.reason]}</p>
      {summaries}
      <fieldset className="mt-4">
        <legend className="text-sm font-medium text-ink">
          What should happen?
        </legend>
        <div className="mt-2 grid gap-2">
          {options.map((o) => (
            <label
              key={o.value}
              className="flex cursor-pointer items-start gap-3 rounded-control border border-line-strong bg-surface p-3 text-sm has-checked:border-accent has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent"
            >
              <input
                type="radio"
                name={groupId}
                value={o.value}
                checked={choice === o.value}
                onChange={() => setChoice(o.value)}
                className="mt-1 accent-accent"
              />
              <span>
                <span className="block font-medium text-ink">{o.title}</span>
                <span className="block text-muted">{o.body}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      {needsPhrase ? (
        <div className="mt-4 max-w-sm">
          <TextField
            label={`Type ${REPLACE_PHRASE} to confirm`}
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
          />
        </div>
      ) : null}
      {error}
      <div className="mt-4">
        <Button
          variant={needsPhrase ? 'danger' : 'primary'}
          disabled={busy || !ready}
          onClick={() =>
            void run(() =>
              choice === 'keep-both'
                ? engine.keepBoth()
                : choice === 'use-cloud'
                  ? engine.useCloud()
                  : engine.replaceCloud(typed),
            )
          }
        >
          {busy ? 'Working…' : 'Continue'}
        </Button>
      </div>
    </div>
  )
}
