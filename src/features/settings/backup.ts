import { z } from 'zod'
import { SCHEMA_VERSION } from '../../app/appStore'
import { parseSnagData, type SnagData } from '../../domain'
import { err, ok, type Result } from '../../shared/storage/result'

/** Backups are small; anything this large is not a Snag file. */
export const MAX_IMPORT_BYTES = 5_000_000

const envelopeSchema = z.object({
  app: z.literal('snag'),
  schemaVersion: z.number().int().min(1),
  exportedAt: z.iso.datetime(),
  data: z.unknown(),
})

export interface ImportPreview {
  data: SnagData
  exportedAt: string
}

/** The JSON text for a backup file. */
export function createExport(data: SnagData, nowIso: string): string {
  return JSON.stringify(
    { app: 'snag', schemaVersion: SCHEMA_VERSION, exportedAt: nowIso, data },
    null,
    2,
  )
}

export function exportFilename(isoDate: string): string {
  return `snag-backup-${isoDate}.json`
}

/**
 * Turns the text of a chosen file into validated data, or a plain-language
 * reason it cannot be used. Never throws and never touches stored data: the
 * caller decides whether to replace anything after the user confirms.
 */
export function parseImport(text: string): Result<ImportPreview, string> {
  if (text.length > MAX_IMPORT_BYTES) {
    return err('That file is too large to be a Snag backup.')
  }

  let json: unknown
  try {
    json = JSON.parse(text)
  } catch {
    return err('That file is not valid JSON, so it cannot be a Snag backup.')
  }

  const envelope = envelopeSchema.safeParse(json)
  if (!envelope.success) {
    return err(
      'That file is not a Snag backup. Choose a file made with Export in Snag.',
    )
  }
  if (envelope.data.schemaVersion > SCHEMA_VERSION) {
    return err(
      'That backup was made by a newer version of Snag. Update the app, then try again.',
    )
  }
  if (envelope.data.schemaVersion < SCHEMA_VERSION) {
    return err(
      'That backup is from an older version of Snag that cannot be imported.',
    )
  }

  const data = parseSnagData(envelope.data.data)
  if (!data.ok) {
    return err(`The backup contains data Snag cannot use. ${data.error}`)
  }
  return ok({ data: data.value, exportedAt: envelope.data.exportedAt })
}

/** One-line description of what a backup holds, for the confirmation step. */
export function describeData(data: SnagData): string {
  const count = (n: number, one: string, many: string) =>
    `${n} ${n === 1 ? one : many}`
  return [
    count(data.lists.length, 'list', 'lists'),
    count(data.products.length, 'item', 'items'),
    count(data.observations.length, 'price', 'prices'),
    count(data.purchases.length, 'purchase', 'purchases'),
    count(data.tasks.length, 'task', 'tasks'),
  ].join(', ')
}
