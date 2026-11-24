import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { createAppStore } from '../../app/appStore'
import {
  createSeedData,
  summarizeBudget,
  SEED_PRODUCT_IDS,
  type SnagData,
} from '../../domain'
import { parseMoney } from '../../domain/money'
import { createMemoryAdapter } from '../../shared/storage'
import {
  fixedClock,
  makeProduct,
  makePurchase,
} from '../../shared/test/factories'
import { renderApp } from '../../shared/test/renderApp'
import { WhereYouStand } from './SpendingSummary'

function renderSummary(data: Pick<SnagData, 'products' | 'purchases'>) {
  const summary = summarizeBudget({
    ...data,
    settings: { budgetCents: null },
  })
  return render(
    <MemoryRouter>
      <WhereYouStand summary={summary} />
    </MemoryRouter>,
  )
}

const amountOf = (text: string | null) => {
  const token = /\$[\d,]+\.\d{2}/.exec(text ?? '')?.[0] ?? ''
  const parsed = parseMoney(token)
  if (!parsed.ok) throw new Error(`not money: ${text}`)
  return parsed.value
}

/** The figure next to a label such as "Spent". */
const figure = (label: string) =>
  screen.getByText(label).nextElementSibling as HTMLElement

describe('WhereYouStand: spent and saved', () => {
  it('with no purchases shows $0 spent and $0 saved and a friendly line', () => {
    renderSummary({ products: [], purchases: [] })
    expect(figure('Spent')).toHaveTextContent('$0.00')
    expect(figure('Saved')).toHaveTextContent('$0.00')
    expect(screen.getByText(/Nothing bought yet/)).toBeInTheDocument()
  })

  it('leads with spent (including tax and shipping) and saved (item prices only)', () => {
    renderSummary({
      products: [
        makeProduct({ id: 'a', status: 'purchased', referenceCents: 8800 }),
      ],
      purchases: [
        makePurchase({
          productId: 'a',
          paidCents: 6800,
          taxCents: 550,
          shippingCents: 300,
        }),
      ],
    })
    expect(figure('Spent')).toHaveTextContent('$76.50')
    expect(figure('Spent')).toHaveTextContent(
      '1 purchase, including any tax and shipping you entered',
    )
    expect(figure('Saved')).toHaveTextContent('$20.00')
  })

  it('shows a net overspend as "Over reference" with the amount, not a negative saving', () => {
    renderSummary({
      products: [
        makeProduct({ id: 'a', status: 'purchased', referenceCents: 8800 }),
      ],
      purchases: [makePurchase({ productId: 'a', paidCents: 9200 })],
    })
    expect(screen.queryByText('Saved')).not.toBeInTheDocument()
    expect(figure('Over reference')).toHaveTextContent('$4.00')
    expect(figure('Over reference').textContent).not.toMatch(/-/)
  })

  it('says how many purchased items were not counted for want of a reference price', () => {
    renderSummary({
      products: [
        makeProduct({ id: 'a', status: 'purchased', referenceCents: 8800 }),
        makeProduct({ id: 'b', status: 'purchased', referenceCents: null }),
        makeProduct({ id: 'c', status: 'purchased', referenceCents: null }),
      ],
      purchases: [
        makePurchase({ id: 'p1', productId: 'a', paidCents: 6800 }),
        makePurchase({ id: 'p2', productId: 'b', paidCents: 1000 }),
        makePurchase({ id: 'p3', productId: 'c', paidCents: 1000 }),
      ],
    })
    expect(
      screen.getByText(
        '2 purchased items have no reference price, so they were not counted in what you saved.',
      ),
    ).toBeInTheDocument()
    expect(figure('Saved')).toHaveTextContent('$20.00')
  })

  it('uses the singular for one item', () => {
    renderSummary({
      products: [
        makeProduct({ id: 'b', status: 'purchased', referenceCents: null }),
      ],
      purchases: [makePurchase({ productId: 'b', paidCents: 1000 })],
    })
    expect(
      screen.getByText(
        '1 purchased item has no reference price, so it was not counted in what you saved.',
      ),
    ).toBeInTheDocument()
  })

  it('copes with very long numbers', () => {
    renderSummary({
      products: [
        makeProduct({
          id: 'a',
          status: 'purchased',
          referenceCents: 9_999_999_999,
        }),
      ],
      purchases: [
        makePurchase({
          productId: 'a',
          paidCents: 1,
          taxCents: 9_999_999_999,
          shippingCents: 9_999_999_999,
        }),
      ],
    })
    expect(figure('Spent')).toHaveTextContent('$199,999,999.99')
    expect(figure('Saved')).toHaveTextContent('$99,999,999.98')
  })
})

describe('WhereYouStand: still to buy', () => {
  const wanted = (
    id: string,
    referenceCents: number | null,
    targetCents: number | null,
  ) => makeProduct({ id, referenceCents, targetCents })

  function rows() {
    const table = screen.getByRole('table', { name: 'Still to buy' })
    return within(table)
      .getAllByRole('row')
      .slice(1) // the visually hidden header row
      .map((row) => ({
        label: within(row).getByRole('rowheader').textContent ?? '',
        value: within(row).getByRole('cell').textContent ?? '',
      }))
  }

  it('is a labelled table: full price, less planned savings, equals to go', () => {
    renderSummary({
      products: [wanted('a', 8800, 5500), wanted('b', 3800, 2900)],
      purchases: [],
    })
    const [full, savings, toGo] = rows()
    expect(full).toEqual({
      label: 'Remaining items at full price',
      value: '$126.00',
    })
    expect(savings?.label).toMatch(/Planned savings/)
    expect(savings?.label).toMatch(/Less:/) // read aloud, not just a minus sign
    expect(savings?.value).toBe('$42.00')
    expect(toGo?.label).toMatch(/To go/)
    expect(toGo?.value).toBe('$84.00')
  })

  it('the three numbers add up on screen', () => {
    renderSummary({
      products: [
        wanted('a', 8800, 5500),
        wanted('b', 3800, null),
        wanted('c', 17495, 14500),
        wanted('d', null, 1000),
      ],
      purchases: [],
    })
    const [full, savings, toGo] = rows()
    expect(
      amountOf(full?.value ?? null) - amountOf(savings?.value ?? null),
    ).toBe(amountOf(toGo?.value ?? null))
  })

  it('counts items with no target at full price, and says how many', () => {
    renderSummary({
      products: [wanted('a', 8800, null), wanted('b', 3800, null)],
      purchases: [],
    })
    expect(
      screen.getByText('2 items have no target, counted at full price.'),
    ).toBeInTheDocument()
    expect(rows()[2]?.value).toBe('$126.00')
  })

  it('leaves out items with no reference price, and says how many', () => {
    renderSummary({
      products: [wanted('a', 8800, 5500), wanted('b', null, 2000)],
      purchases: [],
    })
    expect(
      screen.getByText('1 item has no reference price and is left out.'),
    ).toBeInTheDocument()
    expect(rows()[0]?.value).toBe('$88.00')
  })

  it('does not rely on color: every figure is a labelled row or description term', () => {
    renderSummary({ products: [wanted('a', 8800, 5500)], purchases: [] })
    for (const row of rows()) expect(row.label.trim()).not.toBe('')
    expect(screen.getByText('Spent').tagName).toBe('DT')
  })

  it('says so when nothing is left to buy', () => {
    renderSummary({ products: [], purchases: [] })
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(screen.getByText(/Nothing left on your list/)).toBeInTheDocument()
  })
})

describe('Purchases shows the same figures the calculation layer produces', () => {
  it('Spent, Saved and the to-go rows come straight from summarizeBudget', async () => {
    const adapter = createMemoryAdapter()
    const data = createSeedData(fixedClock)
    const edited = {
      ...data,
      products: data.products.map((p) =>
        p.id === SEED_PRODUCT_IDS.ugg ? { ...p, targetCents: null } : p,
      ),
    }
    await createAppStore(adapter).write('data', edited)
    renderApp('/purchases', adapter)
    await screen.findByRole('heading', { name: 'Where you stand' })
    const summary = summarizeBudget(edited)
    expect(amountOf(figure('Spent').textContent)).toBe(summary.spentCents)
    expect(amountOf(figure('Saved').textContent)).toBe(summary.savedCents)
    const cells = within(
      screen.getByRole('table', { name: 'Still to buy' }),
    ).getAllByRole('cell')
    expect(cells.map((c) => amountOf(c.textContent))).toEqual([
      summary.toGo.fullPriceCents,
      summary.toGo.plannedSavingsCents,
      summary.toGo.toGoCents,
    ])
  })
})

describe('a purchase with no recorded price paid', () => {
  it('says so, and leaves it out of spent and saved', () => {
    renderSummary(createSeedData(fixedClock))
    expect(
      screen.getByText(
        '1 purchased item has no price paid recorded, so it is left out of what you spent and saved.',
      ),
    ).toBeInTheDocument()
    expect(screen.getAllByText('$100.00').length).toBeGreaterThan(0) // the backpack only
  })
})
