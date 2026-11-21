import { useId, useState, type ChangeEvent } from 'react'
import { useData } from '../../data/DataProvider'
import { replaceAll } from '../../data/mutations'
import { formatDate, toIsoDate } from '../../domain/dates'
import { Button } from '../../shared/ui/Button'
import {
  createExport,
  describeData,
  exportFilename,
  MAX_IMPORT_BYTES,
  parseImport,
  type ImportPreview,
} from './backup'

/** Long enough for any browser to start reading the file before it is freed. */
const REVOKE_AFTER_MS = 30_000

function download(filename: string, text: string) {
  const url = URL.createObjectURL(
    new Blob([text], { type: 'application/json' }),
  )
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  // Safari and Firefox ignore clicks on links that are not in the document, and
  // can cancel the download if the URL is revoked immediately.
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), REVOKE_AFTER_MS)
}

export function DataTransfer() {
  const { data, commit } = useData()
  const fileId = useId()
  const [preview, setPreview] = useState<ImportPreview | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)

  function handleExport() {
    setDone(null)
    download(
      exportFilename(toIsoDate(new Date())),
      createExport(data, new Date().toISOString()),
    )
  }

  async function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const input = event.target
    const file = input.files?.[0]
    setPreview(null)
    setProblem(null)
    setDone(null)
    if (!file) return
    if (file.size > MAX_IMPORT_BYTES) {
      setProblem('That file is too large to be a Snag backup.')
    } else {
      let text: string
      try {
        text = await file.text()
      } catch {
        setProblem('That file could not be read. Try choosing it again.')
        input.value = ''
        return
      }
      const parsed = parseImport(text, toIsoDate(new Date()))
      if (parsed.ok) setPreview(parsed.value)
      else setProblem(parsed.error)
    }
    // Lets the same file be chosen again after a problem is fixed.
    input.value = ''
  }

  async function confirmReplace() {
    if (!preview) return
    const result = await commit(replaceAll(preview.data))
    if (result.ok) {
      setDone('Your data has been replaced with the backup.')
      setPreview(null)
    } else {
      setProblem(result.error)
    }
  }

  return (
    <section aria-labelledby="data-heading" className="mb-10 max-w-prose">
      <h2 id="data-heading" className="font-serif text-lg text-ink">
        Your data
      </h2>
      <p className="mt-1 text-muted">
        Everything lives in this browser. Export a backup now and then, and use
        it to move to another device.
      </p>

      <div className="mt-4 flex flex-wrap gap-3">
        <Button variant="secondary" onClick={handleExport}>
          Export a backup
        </Button>
        <label
          htmlFor={fileId}
          className="inline-flex min-h-touch cursor-pointer items-center rounded-control border border-line-strong bg-surface px-4 text-sm font-medium text-ink hover:bg-paper has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent"
        >
          Import a backup
          <input
            id={fileId}
            type="file"
            accept="application/json,.json"
            onChange={(e) => void handleFile(e)}
            className="sr-only"
          />
        </label>
      </div>

      {problem ? (
        <p role="alert" className="mt-4 text-sm text-wait-fg">
          {problem} Your current data has not been changed.
        </p>
      ) : null}
      {done ? (
        <p role="status" className="mt-4 text-sm text-buy-fg">
          {done}
        </p>
      ) : null}

      {preview ? (
        <div
          role="group"
          aria-label="Confirm import"
          className="mt-4 rounded-card border border-line-strong bg-surface p-5"
        >
          <p className="text-ink">
            This backup was made on{' '}
            {formatDate(toIsoDate(new Date(preview.exportedAt)))} and holds{' '}
            {describeData(preview.data)}.
          </p>
          <p className="mt-2 text-sm text-muted">
            Importing replaces everything currently on this device (
            {describeData(data)}). Export a backup first if you want to keep it.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Button variant="danger" onClick={() => void confirmReplace()}>
              Replace my data
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                setPreview(null)
                // The confirmation disappears; keep keyboard focus on the picker.
                document.getElementById(fileId)?.focus()
              }}
            >
              Cancel
            </Button>
          </div>
        </div>
      ) : null}
    </section>
  )
}
