import { z } from 'zod'
import { MIGRATIONS, SCHEMA_VERSION } from '../../app/appStore'
import { parseSnagData, type SnagData } from '../../domain'
import { addDays } from '../../domain/dates'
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
export function parseImport(
  text: string,
  today: string,
): Result<ImportPreview, string> {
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

  // An older backup goes through the same upgrade steps as saved data.
  let upgraded = envelope.data.data
  for (let v = envelope.data.schemaVersion; v < SCHEMA_VERSION; v++) {
    const migrate = MIGRATIONS[v]
    if (!migrate) {
      return err(
        'That backup is from an older version of Snag that cannot be imported.',
      )
    }
    try {
      upgraded = migrate(upgraded)
    } catch {
      return err('That backup could not be upgraded, so it cannot be imported.')
    }
  }

  const data = parseSnagData(upgraded)
  if (!data.ok) {
    return err(`The backup contains data Snag cannot use. ${data.error}`)
  }
  const implausible = implausibleReason(data.value, today)
  if (implausible) {
    return err(`The backup contains data Snag cannot use. ${implausible}`)
  }
  return ok({ data: data.value, exportedAt: envelope.data.exportedAt })
}

/**
 * Rules that only make sense for a file arriving from outside. They are not
 * part of the storage schema on purpose: they depend on today's date or tighten
 * what older versions allowed, and must never make saved data unreadable.
 * `today` is the local `YYYY-MM-DD`; one day of slack covers a backup made in
 * a time zone ahead of this one.
 */
function implausibleReason(data: SnagData, today: string): string | null {
  const latest = addDays(today, 1)
  for (const o of data.observations) {
    if (o.observedCents === 0) {
      return `A price seen on ${o.observedOn} is $0, which is not a real price.`
    }
    if (o.observedOn > latest) {
      return `A price is dated in the future (${o.observedOn}).`
    }
  }
  for (const p of data.purchases) {
    if (p.purchasedOn !== null && p.purchasedOn > latest) {
      return `A purchase is dated in the future (${p.purchasedOn}).`
    }
    if (
      p.purchasedOn !== null &&
      p.returnDeadline !== null &&
      p.returnDeadline < p.purchasedOn
    ) {
      return `A return deadline (${p.returnDeadline}) is before its purchase date (${p.purchasedOn}).`
    }
    if (p.discountCents !== null && p.discountCents > p.itemCents) {
      return 'A discount is larger than the item price.'
    }
  }
  for (const t of data.tasks) {
    if (t.done !== (t.completedAt !== null)) {
      return `Task "${t.title}" has a completion time that does not match whether it is done.`
    }
    // Finishing before the due date is normal; finishing before it existed is not.
    if (t.completedAt !== null && t.completedAt < t.createdAt) {
      return `Task "${t.title}" was completed before it was created.`
    }
  }
  for (const p of data.products) {
    if (p.imageUrl !== undefined && !/^https:\/\//i.test(p.imageUrl)) {
      return `The image link for "${p.name}" must start with https://.`
    }
  }
  return null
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
