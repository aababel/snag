import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { createSeedData, summarizeBudget, SEED_PRODUCT_IDS } from '../../domain'
import { createAppStore } from '../../app/appStore'
import { createMemoryAdapter } from '../../shared/storage'
import { fixedClock } from '../../shared/test/factories'
import { renderApp } from '../../shared/test/renderApp'
import { BudgetStatus } from './BudgetStatus'

function seedWith(referenceless: string[], budgetCents: number | null) {
  const data = createSeedData(fixedClock)
  return {
    ...data,
    products: data.products.map((p) =>
      referenceless.includes(p.id) ? { ...p, referenceCents: null } : p,
    ),
    settings: { ...data.settings, budgetCents },
  }
}

describe('BudgetStatus', () => {
  it('says how many items the after-plan figure leaves out', () => {
    const data = seedWith([SEED_PRODUCT_IDS.ugg, SEED_PRODUCT_IDS.tank], 100000)
    render(
      <MemoryRouter>
        <BudgetStatus summary={summarizeBudget(data)} />
      </MemoryRouter>,
    )
    expect(screen.getByText(/to spare/)).toBeInTheDocument()
    expect(
      screen.getByText(/2 items without a reference price are not counted/),
    ).toBeInTheDocument()
  })

  it('still discloses the exclusion when no wanted item has a reference price', () => {
    const ids = Object.values(SEED_PRODUCT_IDS)
    render(
      <MemoryRouter>
        <BudgetStatus summary={summarizeBudget(seedWith(ids, 100000))} />
      </MemoryRouter>,
    )
    expect(
      screen.getByText(/6 items without a reference price are not counted/),
    ).toBeInTheDocument()
  })

  it('says nothing extra when every item has a reference price', () => {
    render(
      <MemoryRouter>
        <BudgetStatus summary={summarizeBudget(seedWith([], 100000))} />
      </MemoryRouter>,
    )
    expect(screen.queryByText(/not counted/)).not.toBeInTheDocument()
  })
})

describe('Purchases page', () => {
  it('shows the same disclosure', async () => {
    const adapter = createMemoryAdapter()
    await createAppStore(adapter).write(
      'data',
      seedWith([SEED_PRODUCT_IDS.ugg], 100000),
    )
    renderApp('/purchases', adapter)
    expect(
      await screen.findByText(
        /1 item without a reference price is not counted/,
      ),
    ).toBeInTheDocument()
  })
})

describe('Home to-go notes', () => {
  it('says which items are left out for want of a reference price', async () => {
    const adapter = createMemoryAdapter()
    const data = createSeedData(fixedClock)
    await createAppStore(adapter).write('data', {
      ...data,
      products: data.products.map((p) =>
        p.id === SEED_PRODUCT_IDS.ugg ? { ...p, referenceCents: null } : p,
      ),
    })
    renderApp('/', adapter)
    expect(
      await screen.findByText(
        /1 item has no reference price and is left out\./,
      ),
    ).toBeInTheDocument()
  })

  it('says which items are counted at full price for want of a target', async () => {
    const adapter = createMemoryAdapter()
    const data = createSeedData(fixedClock)
    await createAppStore(adapter).write('data', {
      ...data,
      products: data.products.map((p) =>
        p.id === SEED_PRODUCT_IDS.ugg || p.id === SEED_PRODUCT_IDS.tank
          ? { ...p, targetCents: null }
          : p,
      ),
    })
    renderApp('/', adapter)
    expect(
      await screen.findByText(
        /2 items have no target, counted at full price\./,
      ),
    ).toBeInTheDocument()
  })
})
