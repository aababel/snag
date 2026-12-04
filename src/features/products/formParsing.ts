import type { ProductInput } from '../../data/mutations'
import type { Purchase, PurchaseInput } from '../../domain'
import { AVAILABILITY, type Availability, type Product } from '../../domain'
import { formatMoneyInput, parseMoney, type Cents } from '../../domain/money'

/** Raw text from the product form. Money fields are typed by a person. */
export interface ProductFormValues {
  name: string
  color: string
  size: string
  retailer: string
  url: string
  imageUrl: string
  notes: string
  reference: string
  target: string
  consider: string
  availability: Availability
}

export type FieldErrors<K extends string> = Partial<Record<K, string>>

export const EMPTY_PRODUCT_FORM: ProductFormValues = {
  name: '',
  color: '',
  size: '',
  retailer: '',
  url: '',
  imageUrl: '',
  notes: '',
  reference: '',
  target: '',
  consider: '',
  availability: 'unknown',
}

/** Saved values as form text. Anything not recorded is left blank, never guessed. */
export function formValuesFromPurchase(purchase: Purchase): PurchaseFormValues {
  const money = (cents: Cents | null) =>
    cents === null ? '' : formatMoneyInput(cents)
  return {
    paid: money(purchase.paidCents),
    purchasedOn: purchase.purchasedOn ?? '',
    tax: money(purchase.taxCents),
    shipping: money(purchase.shippingCents),
    returnDeadline: purchase.returnDeadline ?? '',
    retailer: purchase.retailer ?? '',
    note: purchase.note ?? '',
  }
}

export function formValuesFromProduct(product: Product): ProductFormValues {
  const money = (cents: Cents | null) =>
    cents === null ? '' : formatMoneyInput(cents)
  return {
    name: product.name,
    color: product.color ?? '',
    size: product.size ?? '',
    retailer: product.retailer ?? '',
    url: product.url ?? '',
    imageUrl: product.imageUrl ?? '',
    notes: product.notes ?? '',
    reference: money(product.referenceCents),
    target: money(product.targetCents),
    consider: money(product.considerCents),
    availability: product.availability,
  }
}

function optionalText(value: string): string | undefined {
  const trimmed = value.trim()
  return trimmed === '' ? undefined : trimmed
}

function isHttpUrl(value: string): boolean {
  try {
    const { protocol } = new URL(value)
    return protocol === 'http:' || protocol === 'https:'
  } catch {
    return false
  }
}

export type ProductFormResult =
  | { ok: true; value: ProductInput }
  | { ok: false; errors: FieldErrors<keyof ProductFormValues> }

export function parseProductForm(values: ProductFormValues): ProductFormResult {
  const errors: FieldErrors<keyof ProductFormValues> = {}

  if (values.name.trim() === '') errors.name = 'Give this item a name.'

  const money = (field: 'reference' | 'target' | 'consider'): Cents | null => {
    if (values[field].trim() === '') return null
    const parsed = parseMoney(values[field])
    if (!parsed.ok) {
      errors[field] = parsed.error
      return null
    }
    return parsed.value
  }
  const referenceCents = money('reference')
  const targetCents = money('target')
  const considerCents = money('consider')
  if (
    !errors.consider &&
    !errors.target &&
    considerCents !== null &&
    targetCents !== null &&
    considerCents < targetCents
  ) {
    errors.consider = 'The consider price cannot be below your buy target.'
  }

  const link = values.url.trim()
  if (link !== '' && !isHttpUrl(link)) {
    errors.url = 'Use a full link that starts with http:// or https://.'
  }
  // Images load straight into the page, so plain http would be blocked or
  // leak the visit; only https is accepted.
  const image = values.imageUrl.trim()
  if (image !== '' && !(isHttpUrl(image) && /^https:/i.test(image))) {
    errors.imageUrl = 'Use a full link that starts with https://.'
  }

  if (!AVAILABILITY.includes(values.availability)) {
    errors.availability = 'Choose an availability.'
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors }

  return {
    ok: true,
    value: {
      name: values.name.trim(),
      color: optionalText(values.color),
      size: optionalText(values.size),
      retailer: optionalText(values.retailer),
      url: optionalText(values.url),
      imageUrl: optionalText(values.imageUrl),
      notes: optionalText(values.notes),
      referenceCents,
      targetCents,
      considerCents,
      availability: values.availability,
    },
  }
}

export interface ObservationFormValues {
  price: string
  observedOn: string
  retailer: string
  note: string
}

export type ObservationFormResult =
  | {
      ok: true
      value: {
        observedCents: Cents
        observedOn: string
        retailer?: string
        note?: string
      }
    }
  | { ok: false; errors: FieldErrors<keyof ObservationFormValues> }

/** `today` is `YYYY-MM-DD`; you cannot have seen a price in the future. */
export function parseObservationForm(
  values: ObservationFormValues,
  today: string,
): ObservationFormResult {
  const errors: FieldErrors<keyof ObservationFormValues> = {}
  const price = parseMoney(values.price)
  if (!price.ok) errors.price = price.error
  else if (price.value === 0) {
    errors.price = 'Enter a price more than $0.'
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(values.observedOn)) {
    errors.observedOn = 'Pick the date you saw this price.'
  } else if (values.observedOn > today) {
    errors.observedOn = 'You can only record prices you have already seen.'
  }

  if (Object.keys(errors).length > 0 || !price.ok) {
    return { ok: false, errors }
  }
  return {
    ok: true,
    value: {
      observedCents: price.value,
      observedOn: values.observedOn,
      retailer: optionalText(values.retailer),
      note: optionalText(values.note),
    },
  }
}

export interface PurchaseFormValues {
  /** Price paid, after any discount. */
  paid: string
  purchasedOn: string
  tax: string
  shipping: string
  returnDeadline: string
  retailer: string
  note: string
}

export type PurchaseFormResult =
  | { ok: true; value: PurchaseInput }
  | { ok: false; errors: FieldErrors<keyof PurchaseFormValues> }

/**
 * Tax and shipping are optional and left unset when blank: Snag never
 * estimates them. There is no discount field: the price paid is already the
 * discounted price, and the saving is calculated from the reference price. `today` is `YYYY-MM-DD`.
 */
export function parsePurchaseForm(
  values: PurchaseFormValues,
  today: string,
  /** Only for editing a purchase saved without a date: it may stay unknown. */
  options: { allowUnknownDate?: boolean } = {},
): PurchaseFormResult {
  const errors: FieldErrors<keyof PurchaseFormValues> = {}

  const paid = parseMoney(values.paid)
  if (!paid.ok) errors.paid = paid.error

  const optionalMoney = (field: 'tax' | 'shipping'): Cents | null => {
    if (values[field].trim() === '') return null
    const parsed = parseMoney(values[field])
    if (!parsed.ok) {
      errors[field] = parsed.error
      return null
    }
    return parsed.value
  }
  const taxCents = optionalMoney('tax')
  const shippingCents = optionalMoney('shipping')

  const isDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v)
  const dateLeftUnknown =
    options.allowUnknownDate === true && values.purchasedOn === ''
  if (dateLeftUnknown) {
    // Nothing to check: unknown stays unknown rather than being invented.
  } else if (!isDate(values.purchasedOn)) {
    errors.purchasedOn = 'Pick the date you bought it.'
  } else if (values.purchasedOn > today) {
    errors.purchasedOn = 'You can only record a purchase you have already made.'
  }
  if (values.returnDeadline !== '') {
    if (!isDate(values.returnDeadline)) {
      errors.returnDeadline = 'Pick a valid return deadline, or leave it blank.'
    } else if (
      isDate(values.purchasedOn) &&
      values.returnDeadline < values.purchasedOn
    ) {
      errors.returnDeadline =
        'The return deadline cannot be before the purchase date.'
    }
  }

  if (Object.keys(errors).length > 0 || !paid.ok) return { ok: false, errors }
  return {
    ok: true,
    value: {
      purchasedOn: dateLeftUnknown ? null : values.purchasedOn,
      paidCents: paid.value,
      taxCents,
      shippingCents,
      returnDeadline:
        values.returnDeadline === '' ? null : values.returnDeadline,
      retailer: optionalText(values.retailer),
      note: optionalText(values.note),
    },
  }
}
