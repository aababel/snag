import {
  priceCheckSchema,
  priceObservationSchema,
  productSchema,
  purchaseSchema,
  settingsSchema,
  shoppingListSchema,
  taskSchema,
  describeZodError,
  type PriceCheck,
  type PriceObservation,
  type Product,
  type Purchase,
  type Settings,
  type ShoppingList,
  type Task,
} from '../domain'
import { err, ok, type Result } from '../shared/storage/result'

/**
 * Mapping between the app's records and database rows (see
 * docs/SUPABASE_MAPPING.md). Everything read back from the cloud is untrusted:
 * `fromRow` runs the same zod schemas as local storage and import, so a bad row
 * is refused, never half-applied.
 */

export const TABLES = [
  'lists',
  'products',
  'price_observations',
  'price_checks',
  'purchases',
  'tasks',
  'settings',
] as const
export type TableName = (typeof TABLES)[number]

/** Parents first, so inserts satisfy foreign keys; deletes go the other way. */
export const WRITE_ORDER: readonly TableName[] = TABLES

/** History: rows are only ever added (or removed with their product). */
export const APPEND_ONLY: ReadonlySet<TableName> = new Set([
  'price_observations',
  'price_checks',
])

export type DomainRecord =
  | ShoppingList
  | Product
  | PriceObservation
  | PriceCheck
  | Purchase
  | Task
  | Settings

export type Row = Record<string, unknown>

/** The schema version cloud rows are written with (matches `SCHEMA_VERSION`). */
export const ROW_SCHEMA_VERSION = 6

interface Field {
  key: string
  col: string
  /** Optional in the app (absent), `null` in the database. */
  optional?: true
  /** A timestamp: read back as an ISO string with a `Z`. */
  ts?: true
}

const f = (key: string, col?: string, extra?: Partial<Field>): Field => ({
  key,
  col: col ?? key,
  ...extra,
})

const FIELDS: Record<Exclude<TableName, 'settings'>, Field[]> = {
  lists: [
    f('id'),
    f('name'),
    f('occasion', 'occasion', { optional: true }),
    f('createdAt', 'created_at', { ts: true }),
  ],
  products: [
    f('id'),
    f('listId', 'list_id'),
    f('name'),
    f('color', 'color', { optional: true }),
    f('size', 'size', { optional: true }),
    f('retailer', 'retailer', { optional: true }),
    f('url', 'url', { optional: true }),
    f('imageUrl', 'image_url', { optional: true }),
    f('referenceCents', 'reference_cents'),
    f('targetCents', 'target_cents'),
    f('considerCents', 'consider_cents'),
    f('availability'),
    f('status'),
    f('notes', 'notes', { optional: true }),
    f('createdAt', 'created_at', { ts: true }),
    f('updatedAt', 'app_updated_at', { ts: true }),
  ],
  price_observations: [
    f('id'),
    f('productId', 'product_id'),
    f('observedCents', 'observed_cents'),
    f('observedOn', 'observed_on'),
    f('retailer', 'retailer', { optional: true }),
    f('note', 'note', { optional: true }),
    f('recordedAt', 'recorded_at', { ts: true }),
    f('source'),
    f('confidence'),
    f('checkedUrl', 'checked_url', { optional: true }),
    f('pageAvailability', 'page_availability', { optional: true }),
  ],
  price_checks: [
    f('id'),
    f('productId', 'product_id'),
    f('checkedAt', 'checked_at', { ts: true }),
    f('url'),
    f('outcome'),
    f('failureKind', 'failure_kind', { optional: true }),
    f('reason', 'reason', { optional: true }),
    f('observationId', 'observation_id', { optional: true }),
  ],
  purchases: [
    f('id'),
    f('productId', 'product_id'),
    f('purchasedOn', 'purchased_on'),
    f('paidCents', 'paid_cents'),
    f('taxCents', 'tax_cents'),
    f('shippingCents', 'shipping_cents'),
    f('returnDeadline', 'return_deadline'),
    f('retailer', 'retailer', { optional: true }),
    f('note', 'note', { optional: true }),
    f('recordedAt', 'recorded_at', { ts: true }),
  ],
  tasks: [
    f('id'),
    f('title'),
    f('kind'),
    f('dueOn', 'due_on'),
    f('productId', 'product_id'),
    f('done'),
    f('completedAt', 'completed_at', { ts: true }),
    f('sourceNote', 'source_note'),
    f('createdAt', 'created_at', { ts: true }),
  ],
}

const SCHEMAS = {
  lists: shoppingListSchema,
  products: productSchema,
  price_observations: priceObservationSchema,
  price_checks: priceCheckSchema,
  purchases: purchaseSchema,
  tasks: taskSchema,
} as const

/** The row id of the single settings record. */
export const SETTINGS_ID = 'me'

export function recordId(table: TableName, record: DomainRecord): string {
  return table === 'settings' ? SETTINGS_ID : (record as { id: string }).id
}

/** A record as a database row, without `user_id` (the caller adds it). */
export function toRow(table: TableName, record: DomainRecord): Row {
  if (table === 'settings') {
    const s = record as Settings
    return {
      budget_cents: s.budgetCents,
      consider_margin_percent: s.considerMarginPercent,
      suggestion_discount_percent: s.suggestionDiscountPercent,
      schema_version: ROW_SCHEMA_VERSION,
    }
  }
  const row: Row = {}
  const source = record as unknown as Record<string, unknown>
  for (const field of FIELDS[table]) {
    row[field.col] = source[field.key] ?? null
  }
  row.schema_version = ROW_SCHEMA_VERSION
  return row
}

function isoTimestamp(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const time = new Date(value).getTime()
  return Number.isNaN(time) ? null : new Date(time).toISOString()
}

/** A database row as a validated record, or the reason it was refused. */
export function fromRow(
  table: TableName,
  row: Row,
): Result<DomainRecord, string> {
  if (
    typeof row.schema_version === 'number' &&
    row.schema_version > ROW_SCHEMA_VERSION
  ) {
    return err(
      `A row in ${table} was written by a newer version of Snag (schema ${row.schema_version}).`,
    )
  }
  if (table === 'settings') {
    const parsed = settingsSchema.safeParse({
      budgetCents: row.budget_cents ?? null,
      considerMarginPercent: row.consider_margin_percent,
      suggestionDiscountPercent: row.suggestion_discount_percent,
    })
    return parsed.success
      ? ok(parsed.data)
      : err(`settings: ${describeZodError(parsed.error)}`)
  }
  const candidate: Record<string, unknown> = {}
  for (const field of FIELDS[table]) {
    let value = row[field.col]
    if (value === undefined || value === null) {
      if (!field.optional) candidate[field.key] = null
      continue
    }
    if (field.ts) {
      const iso = isoTimestamp(value)
      if (iso === null) return err(`${table}.${field.col}: not a timestamp`)
      value = iso
    }
    candidate[field.key] = value
  }
  const parsed = SCHEMAS[table].safeParse(candidate)
  return parsed.success
    ? ok(parsed.data as DomainRecord)
    : err(`${table}: ${describeZodError(parsed.error)}`)
}
