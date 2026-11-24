/**
 * Pure price extraction: HTML in, a price (or a typed failure) out. Nothing
 * here touches the network, so every strategy is tested against small saved
 * HTML fixtures.
 *
 * Strategies are pluggable (`PriceStrategy`) and tried in order:
 *   1. schema.org JSON-LD `Product` / `Offer` data,
 *   2. OpenGraph / product meta tags.
 * A per-retailer parser would be a third strategy; none is needed yet.
 *
 * Honesty rules, enforced here and not left to the UI:
 * - Money is parsed from text into integer cents without floating point.
 * - Only US dollars are accepted; no currency is converted.
 * - A page often shows one default variant's price. `variant` is
 *   `'matched'` only when the page data itself ties the price to the variant
 *   in the link (a Shopify `?variant=` id found on exactly one offer);
 *   otherwise it is `'not-confirmed'`.
 * - Several different prices (a range, or per-option offers we cannot tell
 *   apart) are a failure, never a guess.
 */

export type StockStatus = 'in-stock' | 'out-of-stock' | 'unknown'

export type ExtractionSource = 'json-ld' | 'meta-tags'

export interface ExtractedPrice {
  ok: true
  priceCents: number
  currency: 'USD'
  availability: StockStatus
  source: ExtractionSource
  variant: 'matched' | 'not-confirmed'
  /** A struck-through / list price the page also shows, for information only. */
  listPriceCents?: number
}

export type ExtractionFailureKind =
  'no-price' | 'price-range' | 'unsupported-currency' | 'malformed'

export interface ExtractionFailure {
  ok: false
  kind: ExtractionFailureKind
  reason: string
}

export type Extraction = ExtractedPrice | ExtractionFailure

export interface ExtractionContext {
  /** The address that was fetched (after redirects). */
  pageUrl: string
}

/** A strategy returns `null` when the page simply has nothing of its kind. */
export interface PriceStrategy {
  name: ExtractionSource
  extract(html: string, context: ExtractionContext): Extraction | null
}

// --- small helpers -----------------------------------------------------------

const MAX_CENTS = 100_000_000 // $1,000,000.00: far above any plausible item

/**
 * "68", "68.5", "$1,299.00", 68 -> integer cents, or null. Rejects negatives,
 * more than two decimals, and anything that is not plainly a number.
 */
export function parsePriceToCents(value: unknown): number | null {
  let text: string
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value < 0) return null
    text = String(value)
    if (/e/i.test(text)) return null
  } else if (typeof value === 'string') {
    text = value.trim().replace(/^\$\s*/, '')
  } else {
    return null
  }
  // US thousands separators only: "1,299.00" yes, "1.299,00" no.
  if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(text)) text = text.replace(/,/g, '')
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(text)
  if (!match) return null
  const cents = Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'))
  return Number.isSafeInteger(cents) && cents > 0 && cents <= MAX_CENTS
    ? cents
    : null
}

/** schema.org availability (a URL or a bare word) to Snag's three values. */
export function mapAvailability(value: unknown): StockStatus {
  if (typeof value !== 'string') return 'unknown'
  const word = value
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\/schema\.org\//, '')
    .replace(/[\s_-]/g, '')
  if (word === 'instock' || word === 'limitedavailability') return 'in-stock'
  if (
    word === 'outofstock' ||
    word === 'soldout' ||
    word === 'discontinued' ||
    word === 'oos'
  ) {
    return 'out-of-stock'
  }
  // PreOrder, BackOrder, InStoreOnly, OnlineOnly, ...: not "buy it now".
  return 'unknown'
}

function asArray(value: unknown): unknown[] {
  if (Array.isArray(value)) return value
  return value === undefined || value === null ? [] : [value]
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function typesOf(node: Record<string, unknown>): string[] {
  return asArray(node['@type']).filter(
    (t): t is string => typeof t === 'string',
  )
}

type CurrencyKind = 'USD' | 'other' | 'missing'

function currencyOf(value: unknown): CurrencyKind {
  if (typeof value !== 'string' || value.trim() === '') return 'missing'
  return value.trim().toUpperCase() === 'USD' ? 'USD' : 'other'
}

/** Variant id the owner's link points at (Shopify's `?variant=`), if any. */
function requestedVariant(pageUrl: string): string | null {
  try {
    return new URL(pageUrl).searchParams.get('variant')
  } catch {
    return null
  }
}

function offerVariant(offerUrl: unknown, base: string): string | null {
  if (typeof offerUrl !== 'string') return null
  try {
    return new URL(offerUrl, base).searchParams.get('variant')
  } catch {
    return null
  }
}

// --- JSON-LD -----------------------------------------------------------------

function jsonLdBlocks(html: string): string[] {
  const blocks: string[] = []
  for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
    if (/type\s*=\s*["']?application\/ld\+json/i.test(m[1] ?? '')) {
      blocks.push(m[2] ?? '')
    }
  }
  return blocks
}

/** Every `Product` node in a JSON-LD value, however nested (@graph, arrays). */
function collectProducts(
  value: unknown,
  into: Record<string, unknown>[],
): void {
  if (Array.isArray(value)) {
    for (const item of value) collectProducts(item, into)
    return
  }
  if (!isRecord(value)) return
  if (typesOf(value).includes('Product')) into.push(value)
  if (value['@graph'] !== undefined) collectProducts(value['@graph'], into)
}

interface OfferFacts {
  priceCents: number
  listPriceCents?: number
  currency: CurrencyKind
  availability: StockStatus
  variantId: string | null
}

const LIST_PRICE_TYPE = /list|msrp|strikethrough|retail|regular/i

/**
 * One `Offer`, or an `AggregateOffer`'s `lowPrice`/`highPrice` pair. `price`
 * is the price being charged; entries in `priceSpecification` typed as a list
 * or strikethrough price are reported separately and never used as the price.
 */
function offerFacts(
  offer: Record<string, unknown>,
  base: string,
): OfferFacts[] {
  const availability = mapAvailability(offer.availability)
  const variantId = offerVariant(offer.url, base)

  let currency = currencyOf(offer.priceCurrency)
  let price = parsePriceToCents(offer.price)
  let listPrice: number | undefined

  for (const spec of asArray(offer.priceSpecification)) {
    if (!isRecord(spec)) continue
    const cents = parsePriceToCents(spec.price)
    if (cents === null) continue
    if (LIST_PRICE_TYPE.test(String(spec.priceType ?? ''))) {
      listPrice = cents
    } else if (price === null) {
      price = cents
    }
    if (currency === 'missing') currency = currencyOf(spec.priceCurrency)
  }

  if (typesOf(offer).includes('AggregateOffer') && price === null) {
    const bounds = [
      parsePriceToCents(offer.lowPrice),
      parsePriceToCents(offer.highPrice),
    ]
    return bounds
      .filter((v, i): v is number => v !== null && bounds.indexOf(v) === i)
      .map((cents) => ({
        priceCents: cents,
        currency,
        availability,
        variantId,
      }))
  }
  if (price === null) return []
  return [
    {
      priceCents: price,
      ...(listPrice !== undefined && listPrice !== price
        ? { listPriceCents: listPrice }
        : {}),
      currency,
      availability,
      variantId,
    },
  ]
}

function formatUsd(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`
}

export const jsonLdStrategy: PriceStrategy = {
  name: 'json-ld',
  extract(html, { pageUrl }) {
    const products: Record<string, unknown>[] = []
    let malformed = 0
    for (const block of jsonLdBlocks(html)) {
      try {
        collectProducts(JSON.parse(block.trim()) as unknown, products)
      } catch {
        malformed += 1
      }
    }
    if (products.length === 0) {
      return malformed > 0
        ? {
            ok: false,
            kind: 'malformed',
            reason: 'The page has product data, but it could not be read.',
          }
        : null
    }

    const facts: OfferFacts[] = []
    for (const product of products) {
      for (const offer of asArray(product.offers)) {
        if (isRecord(offer)) facts.push(...offerFacts(offer, pageUrl))
      }
    }
    if (facts.length === 0) {
      return {
        ok: false,
        kind: 'no-price',
        reason: 'The page lists the product but no price.',
      }
    }
    if (facts.some((f) => f.currency === 'other')) {
      return {
        ok: false,
        kind: 'unsupported-currency',
        reason: 'The page prices this in a currency other than US dollars.',
      }
    }
    // A price with no currency at all is not assumed to be dollars.
    if (facts.some((f) => f.currency === 'missing')) {
      return {
        ok: false,
        kind: 'unsupported-currency',
        reason: 'The page does not say what currency the price is in.',
      }
    }

    // Prefer the single offer that carries the variant id from the owner's link.
    const wanted = requestedVariant(pageUrl)
    const exact =
      wanted === null ? [] : facts.filter((f) => f.variantId === wanted)
    const matched = exact.length === 1 ? exact[0]! : null

    const chosen = matched ?? facts[0]!
    const distinct = [...new Set(facts.map((f) => f.priceCents))].sort(
      (a, b) => a - b,
    )
    if (!matched && distinct.length > 1) {
      return {
        ok: false,
        kind: 'price-range',
        reason: `The page shows different prices for different options (${formatUsd(distinct[0]!)} to ${formatUsd(distinct.at(-1)!)}), so no single price was recorded.`,
      }
    }

    // A matched offer's stock is that variant's; otherwise stock only means
    // something when every offer agrees.
    const stocks = new Set(facts.map((f) => f.availability))
    const availability = matched
      ? matched.availability
      : stocks.size === 1
        ? chosen.availability
        : 'unknown'

    return {
      ok: true,
      priceCents: chosen.priceCents,
      currency: 'USD',
      availability,
      source: 'json-ld',
      variant: matched ? 'matched' : 'not-confirmed',
      ...(chosen.listPriceCents !== undefined
        ? { listPriceCents: chosen.listPriceCents }
        : {}),
    }
  },
}

// --- meta tags ---------------------------------------------------------------

function metaTags(html: string): Map<string, string> {
  const found = new Map<string, string>()
  for (const tag of html.matchAll(/<meta\b[^>]*>/gi)) {
    const attrs = new Map<string, string>()
    const pairs = tag[0]
      .slice(5)
      .matchAll(
        /([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g,
      )
    for (const m of pairs) {
      const name = m[1]!.toLowerCase()
      if (!attrs.has(name)) attrs.set(name, m[2] ?? m[3] ?? m[4] ?? '')
    }
    const key = (
      attrs.get('property') ??
      attrs.get('name') ??
      attrs.get('itemprop') ??
      ''
    )
      .trim()
      .toLowerCase()
    const content = attrs.get('content')
    if (key && content !== undefined && !found.has(key)) {
      found.set(key, content.trim())
    }
  }
  return found
}

const META_AMOUNT = ['product:price:amount', 'og:price:amount']
const META_CURRENCY = ['product:price:currency', 'og:price:currency']
const META_AVAILABILITY = ['product:availability', 'og:availability']

export const metaTagStrategy: PriceStrategy = {
  name: 'meta-tags',
  extract(html) {
    const tags = metaTags(html)
    const first = (keys: string[]) =>
      keys.map((k) => tags.get(k)).find((v) => v !== undefined && v !== '')
    const amount = first(META_AMOUNT)
    if (amount === undefined) return null
    const cents = parsePriceToCents(amount)
    if (cents === null) {
      return {
        ok: false,
        kind: 'malformed',
        reason: 'The page has a price tag that could not be read.',
      }
    }
    const currency = currencyOf(first(META_CURRENCY))
    if (currency !== 'USD') {
      return {
        ok: false,
        kind: 'unsupported-currency',
        reason:
          currency === 'other'
            ? 'The page prices this in a currency other than US dollars.'
            : 'The page does not say what currency the price is in.',
      }
    }
    return {
      ok: true,
      priceCents: cents,
      currency: 'USD',
      availability: mapAvailability(first(META_AVAILABILITY)),
      source: 'meta-tags',
      // Meta tags describe the page, never a chosen variant.
      variant: 'not-confirmed',
    }
  },
}

export const DEFAULT_STRATEGIES: readonly PriceStrategy[] = [
  jsonLdStrategy,
  metaTagStrategy,
]

/**
 * Runs the strategies in order. The first price found wins. If none finds
 * one, the first failure is reported (a "malformed" or "range" outcome is more
 * useful than a plain "no price").
 */
export function extractPrice(
  html: string,
  context: ExtractionContext,
  strategies: readonly PriceStrategy[] = DEFAULT_STRATEGIES,
): Extraction {
  let failure: ExtractionFailure | null = null
  for (const strategy of strategies) {
    const outcome = strategy.extract(html, context)
    if (outcome === null) continue
    if (outcome.ok) return outcome
    failure ??= outcome
  }
  return (
    failure ?? {
      ok: false,
      kind: 'no-price',
      reason: 'This page does not show a price Snag can read.',
    }
  )
}
