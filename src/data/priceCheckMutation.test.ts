import { createSeedData, SEED_PRODUCT_IDS, latestObservation } from '../domain'
import type { SnagData } from '../domain'
import { counterTokens, fixedClock } from '../shared/test/factories'
import {
  addObservation,
  deleteProduct,
  recordPriceCheck,
  setProductStatus,
  updateProduct,
  type Deps,
  type Mutation,
  type PriceCheckOutcome,
} from './mutations'

const token = counterTokens()
const deps = (): Deps => ({ clock: fixedClock, token })

function run<T>(data: SnagData, mutation: Mutation<T>) {
  const result = mutation(data, deps())
  if (!result.ok) throw new Error(`Expected success: ${result.error}`)
  return result.value
}
function fails<T>(data: SnagData, mutation: Mutation<T>): string {
  const result = mutation(data, deps())
  if (result.ok) throw new Error('Expected failure')
  return result.error
}

const seed = () => createSeedData(fixedClock)
const ugg = SEED_PRODUCT_IDS.ugg
const link = createSeedData(fixedClock).products.find((p) => p.id === ugg)!.url!
const TODAY = '2026-11-23'

const found: PriceCheckOutcome = {
  ok: true,
  checkedUrl: link,
  priceCents: 14499,
  availability: 'in-stock',
  variant: 'not-confirmed',
}
const blocked: PriceCheckOutcome = {
  ok: false,
  kind: 'blocked',
  reason: 'The store blocked the request.',
}

describe('recordPriceCheck', () => {
  it('records an automatic observation and a check pointing at it', () => {
    const { data, value } = run(
      seed(),
      recordPriceCheck(ugg, link, found, TODAY),
    )
    expect(data.observations).toHaveLength(1)
    expect(value.observation).toMatchObject({
      productId: ugg,
      observedCents: 14499,
      observedOn: TODAY,
      source: 'auto',
      confidence: 'auto-variant-not-confirmed',
      checkedUrl: link,
      pageAvailability: 'in-stock',
      retailer: 'Nordstrom',
    })
    expect(data.priceChecks).toEqual([value.check])
    expect(value.check).toMatchObject({
      outcome: 'ok',
      observationId: value.observation?.id,
      url: link,
    })
  })

  it('never changes the item itself: its stock, link and prices stay as the owner set them', () => {
    const before = seed().products.find((p) => p.id === ugg)
    const after = run(
      seed(),
      recordPriceCheck(
        ugg,
        link,
        { ...found, availability: 'out-of-stock' },
        TODAY,
      ),
    ).data.products.find((p) => p.id === ugg)
    expect(after).toEqual(before)
  })

  it('keeps every earlier price: manual history is appended to, never replaced', () => {
    const manual = run(
      seed(),
      addObservation({
        productId: ugg,
        observedCents: 17495,
        observedOn: '2026-11-20',
      }),
    ).data
    const { data } = run(manual, recordPriceCheck(ugg, link, found, TODAY))
    expect(data.observations.map((o) => [o.source, o.observedCents])).toEqual([
      ['manual', 17495],
      ['auto', 14499],
    ])
    expect(latestObservation(ugg, data.observations)?.source).toBe('auto')
  })

  it('records a failed check with its reason and no price', () => {
    const { data, value } = run(
      seed(),
      recordPriceCheck(ugg, link, blocked, TODAY),
    )
    expect(data.observations).toHaveLength(0)
    expect(value.observation).toBeNull()
    expect(data.priceChecks).toHaveLength(1)
    expect(data.priceChecks[0]).toMatchObject({
      outcome: 'failed',
      failureKind: 'blocked',
      reason: 'The store blocked the request.',
    })
  })

  it('a failed check leaves earlier prices untouched', () => {
    const withPrice = run(
      seed(),
      recordPriceCheck(ugg, link, found, TODAY),
    ).data
    const { data } = run(withPrice, recordPriceCheck(ugg, link, blocked, TODAY))
    expect(data.observations).toEqual(withPrice.observations)
    expect(data.priceChecks).toHaveLength(2)
  })

  it('drops a result when the item link changed while the check ran', () => {
    const edited = run(
      seed(),
      updateProduct(ugg, {
        name: 'UGG Classic Ultra Mini Platform',
        url: 'https://www.nordstrom.com/s/somewhere-else',
        referenceCents: 17495,
        targetCents: 14500,
        considerCents: null,
        availability: 'unknown',
      }),
    ).data
    expect(fails(edited, recordPriceCheck(ugg, link, found, TODAY))).toMatch(
      /link changed/,
    )
  })

  it('refuses unknown, purchased and skipped items', () => {
    expect(
      fails(seed(), recordPriceCheck('product_nope', link, found, TODAY)),
    ).toMatch(/no longer/)
    expect(
      fails(
        seed(),
        recordPriceCheck(SEED_PRODUCT_IDS.backpack, link, found, TODAY),
      ),
    ).toMatch(/still want/)
    const skipped = run(seed(), setProductStatus(ugg, 'skipped')).data
    expect(fails(skipped, recordPriceCheck(ugg, link, found, TODAY))).toMatch(
      /still want/,
    )
  })

  it('refuses a price that is not a whole positive number of cents', () => {
    for (const priceCents of [0, -1, 10.5]) {
      expect(
        fails(
          seed(),
          recordPriceCheck(ugg, link, { ...found, priceCents }, TODAY),
        ),
      ).toBeTruthy()
    }
  })

  it('deleting the item removes its checks too, and the data stays valid', () => {
    const checked = run(seed(), recordPriceCheck(ugg, link, found, TODAY)).data
    const { data } = run(checked, deleteProduct(ugg))
    expect(data.priceChecks).toEqual([])
    expect(data.observations).toEqual([])
  })
})
