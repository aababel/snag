import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { createSeedData, summarizeBudget, SEED_PRODUCT_IDS } from '../../domain'
import { createAppStore } from '../../app/appStore'
import { createMemoryAdapter } from '../../shared/storage'
import { fixedClock } from '../../shared/test/factories'
import { renderApp } from '../../shared/test/renderApp'
import { BudgetStatus } from './BudgetStatus'

function seedWith(targetless: string[], budgetCents: number | null) {
  const data = createSeedData(fixedClock)
  return {
    ...data,
    products: data.products.map((p) =>
      targetless.includes(p.id) ? { ...p, targetCents: null } : p,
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
      screen.getByText(/2 items without a target are not counted/),
    ).toBeInTheDocument()
  })

  it('still discloses the exclusion when no wanted item has a target', () => {
    const ids = Object.values(SEED_PRODUCT_IDS)
    render(
      <MemoryRouter>
        <BudgetStatus summary={summarizeBudget(seedWith(ids, 100000))} />
      </MemoryRouter>,
    )
    expect(
      screen.getByText(/6 items without a target are not counted/),
    ).toBeInTheDocument()
  })

  it('says nothing extra when every item has a target', () => {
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
      await screen.findByText(/1 item without a target is not counted/),
    ).toBeInTheDocument()
  })
})

describe('Home savings basis', () => {
  it('says which items the reference comparison leaves out', async () => {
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
        /1 item with a target has no reference price, so it is left out of that comparison\./,
      ),
    ).toBeInTheDocument()
  })
})
