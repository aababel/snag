import {
  createSeedData,
  SEED_PRODUCT_IDS,
  type PriceObservation,
  type SnagData,
} from '../../domain'
import { fixedClock } from '../../shared/test/factories'
import { attentionItems, returnsClosingSoon } from './attention'

const TODAY = '2026-11-19'

function seedWith(overrides: Partial<SnagData>): SnagData {
  return { ...createSeedData(fixedClock), ...overrides }
}

function obs(productId: string, cents: number, id: string): PriceObservation {
  return {
    id,
    productId,
    observedCents: cents,
    observedOn: '2026-11-18',
    recordedAt: '2026-11-19T12:00:00.000Z',
    source: 'manual',
    confidence: 'owner-entered',
  }
}

describe('attentionItems', () => {
  it('asks for a price on every unpurchased seed item and skips the bought backpack and hoodie', () => {
    const items = attentionItems(createSeedData(fixedClock), TODAY)
    expect(items).toHaveLength(5)
    expect(items.every((i) => i.kind === 'needs-price')).toBe(true)
    expect(items.some((i) => i.productId === SEED_PRODUCT_IDS.backpack)).toBe(
      false,
    )
  })

  it('puts Buy now first and drops the price request for that item', () => {
    const data = seedWith({
      observations: [obs(SEED_PRODUCT_IDS.ugg, 14000, 'observation_1')],
    })
    const items = attentionItems(data, TODAY)
    expect(items[0]).toMatchObject({
      kind: 'buy-now',
      productId: SEED_PRODUCT_IDS.ugg,
    })
    expect(items).toHaveLength(5)
    expect(
      items.filter((i) => i.productId === SEED_PRODUCT_IDS.ugg),
    ).toHaveLength(1)
  })

  it('does not nag about items that are Consider or Wait', () => {
    const data = seedWith({
      observations: [
        obs(SEED_PRODUCT_IDS.ugg, 15500, 'observation_1'), // consider
        obs(SEED_PRODUCT_IDS.shorts, 9900, 'observation_2'), // wait
      ],
    })
    const ids = attentionItems(data, TODAY).map((i) => i.productId)
    expect(ids).not.toContain(SEED_PRODUCT_IDS.ugg)
    expect(ids).not.toContain(SEED_PRODUCT_IDS.shorts)
  })

  it('asks for a target when a price exists but there is no target', () => {
    const base = createSeedData(fixedClock)
    const products = base.products.map((p) =>
      p.id === SEED_PRODUCT_IDS.tank ? { ...p, targetCents: null } : p,
    )
    const data = seedWith({
      products,
      observations: [obs(SEED_PRODUCT_IDS.tank, 3000, 'observation_1')],
    })
    const item = attentionItems(data, TODAY).find(
      (i) => i.productId === SEED_PRODUCT_IDS.tank,
    )
    expect(item?.kind).toBe('needs-target')
  })

  it('no longer carries return windows: those live on Purchases', () => {
    const base = createSeedData(fixedClock)
    const purchases = [{ ...base.purchases[0]!, returnDeadline: '2026-11-25' }]
    const kinds = attentionItems(seedWith({ purchases }), TODAY).map(
      (i) => i.kind,
    )
    expect(kinds).not.toContain('return-soon')
  })

  it('ignores skipped items', () => {
    const base = createSeedData(fixedClock)
    const products = base.products.map((p) =>
      p.id === SEED_PRODUCT_IDS.ugg ? { ...p, status: 'skipped' as const } : p,
    )
    const ids = attentionItems(seedWith({ products }), TODAY).map(
      (i) => i.productId,
    )
    expect(ids).not.toContain(SEED_PRODUCT_IDS.ugg)
  })
})

describe('returnsClosingSoon', () => {
  const base = createSeedData(fixedClock)
  const purchase = (returnDeadline: string | null) => ({
    ...base.purchases[0]!,
    returnDeadline,
  })
  const messages = (deadline: string | null) =>
    returnsClosingSoon(
      seedWith({ purchases: [purchase(deadline)] }),
      TODAY,
    ).map((i) => i.message)

  it('warns when a return window closes within two weeks, not before or after', () => {
    expect(messages('2026-12-03')[0]).toMatch(/Dec 3, 2026 \(in 14 days\)/)
    expect(messages('2026-11-19')[0]).toMatch(/today/)
    expect(messages('2026-12-04')).toEqual([]) // 15 days out
    expect(messages('2026-11-18')).toEqual([]) // already closed
    expect(messages(null)).toEqual([])
  })

  it('names the item and links it to its list', () => {
    const [item] = returnsClosingSoon(
      seedWith({ purchases: [purchase('2026-11-25')] }),
      TODAY,
    )
    expect(item?.productName).toBe('Supreme Fleece Backpack')
    expect(item?.productId).toBe(SEED_PRODUCT_IDS.backpack)
    expect(item?.kind).toBe('return-soon')
  })

  it('lists the soonest deadline first', () => {
    const second = {
      ...base.purchases[0]!,
      id: 'purchase_second',
      productId: SEED_PRODUCT_IDS.ugg,
      returnDeadline: '2026-11-21',
    }
    const items = returnsClosingSoon(
      seedWith({
        products: base.products.map((p) =>
          p.id === SEED_PRODUCT_IDS.ugg
            ? { ...p, status: 'purchased' as const }
            : p,
        ),
        purchases: [purchase('2026-11-28'), second],
      }),
      TODAY,
    )
    expect(items.map((i) => i.productId)).toEqual([
      SEED_PRODUCT_IDS.ugg,
      SEED_PRODUCT_IDS.backpack,
    ])
  })
})
