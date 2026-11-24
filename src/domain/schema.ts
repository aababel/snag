import { z } from 'zod'
import { err, ok, type Result } from '../shared/storage/result'
import { MAX_CENTS } from './money'

/**
 * Domain model, defined once as runtime schemas; TypeScript types are derived
 * from them so stored and imported data is validated against the same rules the
 * code assumes. Money is integer cents. `null` means "not set" (never zero).
 */

const cents = z.number().int().min(0).max(MAX_CENTS)
const id = z.string().min(1).max(100)
const text = z.string().trim().min(1).max(200)
const note = z.string().trim().min(1).max(2000)
const isoDate = z.iso.date()
const isoDateTime = z.iso.datetime()
const httpUrl = z
  .string()
  .max(2048)
  .refine((value) => {
    try {
      const { protocol } = new URL(value)
      return protocol === 'https:' || protocol === 'http:'
    } catch {
      return false
    }
  }, 'Must be an http or https link')

export const AVAILABILITY = ['in-stock', 'out-of-stock', 'unknown'] as const
export const PRODUCT_STATUSES = ['wanted', 'purchased', 'skipped'] as const
export const TASK_KINDS = [
  'price-check',
  'purchase',
  'promotion',
  'custom',
] as const

export const shoppingListSchema = z.object({
  id,
  name: text,
  occasion: text.optional(),
  createdAt: isoDateTime,
})

export const productSchema = z
  .object({
    id,
    listId: id,
    name: text,
    color: text.optional(),
    size: text.optional(),
    retailer: text.optional(),
    url: httpUrl.optional(),
    imageUrl: httpUrl.optional(),
    /** Reference price: the typical or list price used as a yardstick. */
    referenceCents: cents.nullable(),
    /** Projected sale target: the price at which to buy. */
    targetCents: cents.nullable(),
    /** Optional per-product ceiling for CONSIDER; overrides the default margin. */
    considerCents: cents.nullable(),
    availability: z.enum(AVAILABILITY),
    status: z.enum(PRODUCT_STATUSES),
    notes: note.optional(),
    createdAt: isoDateTime,
    updatedAt: isoDateTime,
  })
  .refine(
    (p) =>
      p.considerCents === null ||
      p.targetCents === null ||
      p.considerCents >= p.targetCents,
    {
      message: 'The consider price cannot be below the buy target',
      path: ['considerCents'],
    },
  )

/** One dated price you saw. Append-only: observations are never edited. */
export const priceObservationSchema = z.object({
  id,
  productId: id,
  observedCents: cents,
  observedOn: isoDate,
  retailer: text.optional(),
  note: note.optional(),
  recordedAt: isoDateTime,
})

/**
 * What was actually paid. Tax and shipping are entered, never guessed. The
 * discount is not stored: `paidCents` is already the price after any discount,
 * and the saving is calculated from the product's reference price.
 */
export const purchaseSchema = z.object({
  id,
  productId: id,
  /** `null` when the date is not known (for example, a pre-existing purchase). */
  purchasedOn: isoDate.nullable(),
  /**
   * Item price paid, after any discount, before tax and shipping. `null` when
   * the item is known to be bought but what was paid was not recorded: never
   * guessed, and left out of every spend and savings total.
   */
  paidCents: cents.nullable(),
  taxCents: cents.nullable(),
  shippingCents: cents.nullable(),
  returnDeadline: isoDate.nullable(),
  retailer: text.optional(),
  note: note.optional(),
  recordedAt: isoDateTime,
})

export const taskSchema = z
  .object({
    id,
    title: text,
    kind: z.enum(TASK_KINDS),
    dueOn: isoDate.nullable(),
    productId: id.nullable(),
    done: z.boolean(),
    completedAt: isoDateTime.nullable(),
    /**
     * Required for `promotion`: where the retailer announced it. Anything
     * without a source is your own scheduled check, not a confirmed sale.
     */
    sourceNote: note.nullable(),
    createdAt: isoDateTime,
  })
  .refine((t) => t.kind !== 'promotion' || t.sourceNote !== null, {
    message: 'A promotion needs a source note saying who announced it',
    path: ['sourceNote'],
  })

export const settingsSchema = z.object({
  /** Optional; never defaulted to an invented amount. */
  budgetCents: cents.nullable(),
  /** CONSIDER ceiling = target + this percent, unless a product overrides it. */
  considerMarginPercent: z.number().int().min(0).max(100),
  /** Suggested target = reference price minus this percent. Whole number, 1 to 90. */
  suggestionDiscountPercent: z.number().int().min(1).max(90),
})

export type ShoppingList = z.infer<typeof shoppingListSchema>
export type Product = z.infer<typeof productSchema>
export type PriceObservation = z.infer<typeof priceObservationSchema>
export type Purchase = z.infer<typeof purchaseSchema>
export type Task = z.infer<typeof taskSchema>
export type Settings = z.infer<typeof settingsSchema>
export type Availability = (typeof AVAILABILITY)[number]
export type ProductStatus = (typeof PRODUCT_STATUSES)[number]
export type TaskKind = (typeof TASK_KINDS)[number]

export const DEFAULT_CONSIDER_MARGIN_PERCENT = 15

export const DEFAULT_SUGGESTION_DISCOUNT_PERCENT = 20

export const DEFAULT_SETTINGS: Settings = {
  budgetCents: null,
  considerMarginPercent: DEFAULT_CONSIDER_MARGIN_PERCENT,
  suggestionDiscountPercent: DEFAULT_SUGGESTION_DISCOUNT_PERCENT,
}

/** Everything Snag persists, and exactly what export and import carry. */
export const snagDataSchema = z.object({
  lists: z.array(shoppingListSchema),
  products: z.array(productSchema),
  observations: z.array(priceObservationSchema),
  purchases: z.array(purchaseSchema),
  tasks: z.array(taskSchema),
  settings: settingsSchema,
})

export type SnagData = z.infer<typeof snagDataSchema>

export function emptyData(): SnagData {
  return {
    lists: [],
    products: [],
    observations: [],
    purchases: [],
    tasks: [],
    settings: { ...DEFAULT_SETTINGS },
  }
}

function describeIssue(issue: z.core.$ZodIssue): string {
  const path = issue.path.map(String).join('.')
  return path ? `${path}: ${issue.message}` : issue.message
}

/** Short, human-readable summary of a failed parse (first few issues). */
export function describeZodError(error: z.ZodError): string {
  const issues = error.issues.slice(0, 3).map(describeIssue)
  const more = error.issues.length - issues.length
  return more > 0
    ? `${issues.join('; ')} (and ${more} more)`
    : issues.join('; ')
}

function duplicateId(items: readonly { id: string }[]): string | null {
  const seen = new Set<string>()
  for (const item of items) {
    if (seen.has(item.id)) return item.id
    seen.add(item.id)
  }
  return null
}

/**
 * Cross-record rules zod cannot express per record: unique ids, references that
 * resolve, and a purchased product having exactly one purchase record.
 */
function checkIntegrity(data: SnagData): string | null {
  const collections: [string, readonly { id: string }[]][] = [
    ['lists', data.lists],
    ['products', data.products],
    ['observations', data.observations],
    ['purchases', data.purchases],
    ['tasks', data.tasks],
  ]
  for (const [name, items] of collections) {
    const dup = duplicateId(items)
    if (dup) return `Duplicate id "${dup}" in ${name}`
  }

  const listIds = new Set(data.lists.map((l) => l.id))
  const productIds = new Set(data.products.map((p) => p.id))
  for (const p of data.products) {
    if (!listIds.has(p.listId)) {
      return `Product "${p.name}" refers to a list that does not exist`
    }
  }
  for (const o of data.observations) {
    if (!productIds.has(o.productId)) {
      return `Price observation "${o.id}" refers to a product that does not exist`
    }
  }
  for (const t of data.tasks) {
    if (t.productId !== null && !productIds.has(t.productId)) {
      return `Task "${t.title}" refers to a product that does not exist`
    }
  }

  const purchaseCounts = new Map<string, number>()
  for (const pu of data.purchases) {
    if (!productIds.has(pu.productId)) {
      return `Purchase "${pu.id}" refers to a product that does not exist`
    }
    purchaseCounts.set(
      pu.productId,
      (purchaseCounts.get(pu.productId) ?? 0) + 1,
    )
  }
  for (const p of data.products) {
    const count = purchaseCounts.get(p.id) ?? 0
    if (p.status === 'purchased' && count !== 1) {
      return `Purchased product "${p.name}" must have exactly one purchase record`
    }
    if (p.status !== 'purchased' && count > 0) {
      return `Product "${p.name}" has a purchase record but is not marked purchased`
    }
  }
  return null
}

/** Validates untrusted data (storage or import) into a consistent `SnagData`. */
export function parseSnagData(input: unknown): Result<SnagData, string> {
  const parsed = snagDataSchema.safeParse(input)
  if (!parsed.success) return err(describeZodError(parsed.error))
  const problem = checkIntegrity(parsed.data)
  return problem ? err(problem) : ok(parsed.data)
}
