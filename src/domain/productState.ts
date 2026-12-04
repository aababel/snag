import { err, ok, type Result } from '../shared/storage/result'
import { newId, type TokenSource } from './ids'
import type { Clock } from './pricing'
import {
  describeZodError,
  purchaseSchema,
  type Product,
  type ProductStatus,
  type Purchase,
} from './schema'

/** Which status changes are legal at all. */
const ALLOWED: Record<ProductStatus, readonly ProductStatus[]> = {
  wanted: ['purchased', 'skipped'],
  purchased: ['wanted'],
  skipped: ['wanted'],
}

export function canTransition(from: ProductStatus, to: ProductStatus): boolean {
  return ALLOWED[from].includes(to)
}

/**
 * Moves a product between wanted and skipped. Entering or leaving `purchased`
 * must go through `recordPurchase` / `undoPurchase` so a purchased product
 * always has exactly one purchase record.
 */
export function transitionProduct(
  product: Product,
  to: ProductStatus,
  clock: Clock,
): Result<Product, string> {
  if (to === 'purchased') {
    return err('Record a purchase to mark this as purchased.')
  }
  if (product.status === 'purchased') {
    return err('Undo the purchase first to put this back on your list.')
  }
  if (!canTransition(product.status, to)) {
    return err(`This item is already ${product.status}.`)
  }
  return ok({ ...product, status: to, updatedAt: clock.nowIso() })
}

export interface PurchaseInput {
  purchasedOn: string | null
  /** Item price paid, after any discount, before tax and shipping. */
  paidCents: number
  taxCents?: number | null
  shippingCents?: number | null
  returnDeadline?: string | null
  retailer?: string
  note?: string
}

export function recordPurchase(
  product: Product,
  input: PurchaseInput,
  deps: { clock: Clock; token?: TokenSource },
): Result<{ product: Product; purchase: Purchase }, string> {
  if (product.status !== 'wanted') {
    return err(
      product.status === 'purchased'
        ? 'This item is already marked purchased.'
        : 'Put this item back on your list before recording a purchase.',
    )
  }
  const now = deps.clock.nowIso()
  const parsed = purchaseSchema.safeParse({
    id: newId('purchase', deps.token),
    productId: product.id,
    purchasedOn: input.purchasedOn,
    paidCents: input.paidCents,
    taxCents: input.taxCents ?? null,
    shippingCents: input.shippingCents ?? null,
    returnDeadline: input.returnDeadline ?? null,
    retailer: input.retailer,
    note: input.note,
    recordedAt: now,
  })
  if (!parsed.success) return err(describeZodError(parsed.error))
  return ok({
    product: { ...product, status: 'purchased', updatedAt: now },
    purchase: parsed.data,
  })
}

/**
 * Corrects what was entered for a purchase. The record keeps its id, product and
 * first-recorded time; everything else is replaced, so a blank field clears.
 */
export function editPurchase(
  purchase: Purchase,
  input: PurchaseInput,
): Result<Purchase, string> {
  const parsed = purchaseSchema.safeParse({
    id: purchase.id,
    productId: purchase.productId,
    purchasedOn: input.purchasedOn,
    paidCents: input.paidCents,
    taxCents: input.taxCents ?? null,
    shippingCents: input.shippingCents ?? null,
    returnDeadline: input.returnDeadline ?? null,
    retailer: input.retailer,
    note: input.note,
    recordedAt: purchase.recordedAt,
  })
  return parsed.success ? ok(parsed.data) : err(describeZodError(parsed.error))
}

/** Reverses a purchase recorded by mistake: the product returns to wanted. */
export function undoPurchase(
  product: Product,
  purchases: readonly Purchase[],
  clock: Clock,
): Result<{ product: Product; purchases: Purchase[] }, string> {
  if (product.status !== 'purchased') {
    return err('This item has no purchase to undo.')
  }
  return ok({
    product: { ...product, status: 'wanted', updatedAt: clock.nowIso() },
    purchases: purchases.filter((p) => p.productId !== product.id),
  })
}
