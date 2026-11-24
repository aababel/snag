// @vitest-environment node
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  extractPrice,
  jsonLdStrategy,
  mapAvailability,
  metaTagStrategy,
  parsePriceToCents,
  type PriceStrategy,
} from './priceParsers.js'

const here = dirname(fileURLToPath(import.meta.url))
const fixture = (name: string) =>
  readFileSync(join(here, 'fixtures', name), 'utf8')
const PAGE = 'https://shop.example.com/products/jeans'

function extract(name: string, pageUrl = PAGE) {
  return extractPrice(fixture(name), { pageUrl })
}

describe('parsePriceToCents', () => {
  it.each([
    ['68', 6800],
    ['68.00', 6800],
    ['68.5', 6850],
    ['$68.99', 6899],
    ['1,299.50', 129950],
    [29, 2900],
    [0.5, 50],
    [' 12.34 ', 1234],
  ])('reads %j as %i cents', (input, cents) => {
    expect(parsePriceToCents(input)).toBe(cents)
  })

  it.each([
    '',
    'free',
    'call us',
    '-5',
    '12.345',
    '1.299,00',
    '68 USD',
    '1e3',
    0,
    -1,
    NaN,
    Infinity,
    1e12,
    null,
    undefined,
    {},
  ])('rejects %j', (input) => {
    expect(parsePriceToCents(input)).toBeNull()
  })

  it('never goes through floating point for the cents', () => {
    expect(parsePriceToCents('19.99')).toBe(1999)
    expect(parsePriceToCents('0.29')).toBe(29)
    expect(parsePriceToCents('1.15')).toBe(115)
  })
})

describe('mapAvailability', () => {
  it.each([
    ['https://schema.org/InStock', 'in-stock'],
    ['http://schema.org/LimitedAvailability', 'in-stock'],
    ['InStock', 'in-stock'],
    ['https://schema.org/OutOfStock', 'out-of-stock'],
    ['SoldOut', 'out-of-stock'],
    ['Discontinued', 'out-of-stock'],
    ['https://schema.org/PreOrder', 'unknown'],
    ['BackOrder', 'unknown'],
    ['', 'unknown'],
    [undefined, 'unknown'],
    [42, 'unknown'],
  ])('%j is %s', (input, expected) => {
    expect(mapAvailability(input)).toBe(expected)
  })
})

describe('JSON-LD strategy', () => {
  it('reads a single offer', () => {
    expect(extract('jsonld-single-offer.html')).toEqual({
      ok: true,
      priceCents: 6800,
      currency: 'USD',
      availability: 'in-stock',
      source: 'json-ld',
      variant: 'not-confirmed',
    })
  })

  it('takes an offers array whose prices all agree, with a numeric price', () => {
    expect(extract('jsonld-same-price-array.html')).toMatchObject({
      ok: true,
      priceCents: 2900,
      availability: 'in-stock',
      variant: 'not-confirmed',
    })
  })

  it('refuses an offers array with different prices when the variant is unknown', () => {
    const result = extract('jsonld-variant-offers.html')
    expect(result).toMatchObject({ ok: false, kind: 'price-range' })
    expect(result.ok ? '' : result.reason).toBe(
      'The page shows different prices for different options ($68.00 to $88.00), so no single price was recorded.',
    )
  })

  it('does not match a variant when the link carries a different or no id', () => {
    expect(
      extract('jsonld-variant-offers.html', `${PAGE}?variant=999`),
    ).toMatchObject({ ok: false, kind: 'price-range' })
  })

  it('picks the offer proved to be the linked variant, and says so', () => {
    expect(
      extract('jsonld-variant-offers.html', `${PAGE}?variant=111`),
    ).toEqual({
      ok: true,
      priceCents: 6800,
      currency: 'USD',
      availability: 'in-stock',
      source: 'json-ld',
      variant: 'matched',
    })
  })

  it("uses the matched variant's own stock, not another option's", () => {
    expect(
      extract('jsonld-variant-offers.html', `${PAGE}?variant=222`),
    ).toMatchObject({
      ok: true,
      priceCents: 8800,
      availability: 'out-of-stock',
      variant: 'matched',
    })
  })

  it('refuses an AggregateOffer price range', () => {
    const result = extract('jsonld-aggregate-range.html')
    expect(result).toMatchObject({ ok: false, kind: 'price-range' })
    expect(result.ok ? '' : result.reason).toContain('$145.00 to $174.95')
  })

  it('accepts an AggregateOffer whose low and high are the same price', () => {
    expect(extract('jsonld-aggregate-flat.html')).toMatchObject({
      ok: true,
      priceCents: 14500,
      variant: 'not-confirmed',
    })
  })

  it('uses the sale price as the price and keeps the list price apart', () => {
    expect(extract('jsonld-sale-vs-list.html')).toMatchObject({
      ok: true,
      priceCents: 5950,
      listPriceCents: 8500,
      variant: 'not-confirmed',
    })
  })

  it('reports out of stock', () => {
    expect(extract('jsonld-out-of-stock.html')).toMatchObject({
      ok: true,
      priceCents: 15000,
      availability: 'out-of-stock',
    })
  })

  it('finds a product inside @graph, with a multi-type @type, thousands separators and a lowercase currency', () => {
    expect(extract('jsonld-graph.html')).toMatchObject({
      ok: true,
      priceCents: 129950,
      currency: 'USD',
    })
  })

  it('refuses a currency other than US dollars', () => {
    expect(extract('jsonld-cad.html')).toMatchObject({
      ok: false,
      kind: 'unsupported-currency',
    })
  })

  it('does not assume dollars when the page names no currency', () => {
    expect(extract('jsonld-no-currency.html')).toMatchObject({
      ok: false,
      kind: 'unsupported-currency',
    })
  })

  it('reports a product with no offers or an unreadable price as no price', () => {
    expect(extract('jsonld-no-offers.html')).toMatchObject({
      ok: false,
      kind: 'no-price',
    })
    expect(extract('jsonld-bad-price.html')).toMatchObject({
      ok: false,
      kind: 'no-price',
    })
  })

  it('reports malformed JSON-LD without throwing', () => {
    expect(extract('jsonld-malformed.html')).toMatchObject({
      ok: false,
      kind: 'malformed',
    })
  })

  it('returns null (nothing of its kind) for a page with no JSON-LD', () => {
    expect(
      jsonLdStrategy.extract(fixture('no-price.html'), { pageUrl: PAGE }),
    ).toBeNull()
  })
})

describe('meta tag strategy', () => {
  it('reads OpenGraph product price tags, never confirming a variant', () => {
    expect(extract('meta-only.html')).toEqual({
      ok: true,
      priceCents: 4760,
      currency: 'USD',
      availability: 'in-stock', // OpenGraph writes "in stock" with a space
      source: 'meta-tags',
      variant: 'not-confirmed',
    })
  })

  it('refuses a price tag with no currency, and one it cannot read', () => {
    expect(extract('meta-no-currency.html')).toMatchObject({
      ok: false,
      kind: 'unsupported-currency',
    })
    expect(extract('meta-bad-amount.html')).toMatchObject({
      ok: false,
      kind: 'malformed',
    })
  })

  it('returns null for a page with no price tags', () => {
    expect(
      metaTagStrategy.extract(fixture('no-price.html'), { pageUrl: PAGE }),
    ).toBeNull()
  })
})

describe('extractPrice (strategy order)', () => {
  it('prefers JSON-LD over meta tags', () => {
    const html = `${fixture('jsonld-single-offer.html')}<meta property="product:price:amount" content="1.00"><meta property="product:price:currency" content="USD">`
    expect(extractPrice(html, { pageUrl: PAGE })).toMatchObject({
      ok: true,
      priceCents: 6800,
      source: 'json-ld',
    })
  })

  it('falls back to meta tags when JSON-LD is unreadable', () => {
    const html = fixture('jsonld-malformed.html').replace(
      '</head>',
      '<meta property="product:price:amount" content="47.60"><meta property="product:price:currency" content="USD"></head>',
    )
    expect(extractPrice(html, { pageUrl: PAGE })).toMatchObject({
      ok: true,
      priceCents: 4760,
      source: 'meta-tags',
    })
  })

  it('reports no price for a page with neither', () => {
    expect(extract('no-price.html')).toEqual({
      ok: false,
      kind: 'no-price',
      reason: 'This page does not show a price Snag can read.',
    })
  })

  it('keeps the first (most specific) failure', () => {
    const html = fixture('jsonld-aggregate-range.html').replace(
      '</head>',
      '<meta property="product:price:amount" content="free"></head>',
    )
    expect(extractPrice(html, { pageUrl: PAGE })).toMatchObject({
      ok: false,
      kind: 'price-range',
    })
  })

  it('accepts any strategy list, so a retailer parser can be plugged in and tested alone', () => {
    const retailer: PriceStrategy = {
      name: 'meta-tags',
      extract: () => ({
        ok: true,
        priceCents: 100,
        currency: 'USD',
        availability: 'unknown',
        source: 'meta-tags',
        variant: 'not-confirmed',
      }),
    }
    expect(
      extractPrice('<html></html>', { pageUrl: PAGE }, [retailer]),
    ).toMatchObject({ ok: true, priceCents: 100 })
  })

  it('never throws on empty or hostile input', () => {
    for (const html of [
      '',
      '<',
      '<script type="application/ld+json">',
      '\u0000'.repeat(50),
    ]) {
      expect(extractPrice(html, { pageUrl: 'not a url' }).ok).toBe(false)
    }
  })
})
