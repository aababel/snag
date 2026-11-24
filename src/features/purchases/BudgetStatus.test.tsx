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
      screen.getByText(/5 items without a reference price are not counted/),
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

describe('Purchases to-go notes', () => {
  it('says which items are left out for want of a reference price', async () => {
    const adapter = createMemoryAdapter()
    const data = createSeedData(fixedClock)
    await createAppStore(adapter).write('data', {
      ...data,
      products: data.products.map((p) =>
        p.id === SEED_PRODUCT_IDS.ugg ? { ...p, referenceCents: null } : p,
      ),
    })
    renderApp('/purchases', adapter)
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
    renderApp('/purchases', adapter)
    expect(
      await screen.findByText(
        /2 items have no target, counted at full price\./,
      ),
    ).toBeInTheDocument()
  })
})

describe('BudgetStatus: automatic budget', () => {
  const show = (budgetCents: number | null, referenceless: string[] = []) =>
    render(
      <MemoryRouter>
        <BudgetStatus
          summary={summarizeBudget(seedWith(referenceless, budgetCents))}
        />
      </MemoryRouter>,
    )

  it('is labelled automatic, says why, and links to the budget field', () => {
    show(null)
    expect(
      screen.getByRole('heading', { name: 'Budget (automatic)' }),
    ).toBeInTheDocument()
    expect(
      screen.getByText(
        /No budget set, so this uses the full price of everything on your list\. Want a different limit\?/,
      ),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: 'Set your budget' }),
    ).toHaveAttribute('href', '/settings#budget')
    // $618.95 of reference prices (the hoodie has none); $100.00 spent.
    expect(screen.getByText(/ spent\./).textContent).toContain('$618.95')
    expect(screen.getByText(/ spent\./).textContent).toContain('$518.95 left')
  })

  it('goes away once the owner sets a budget', () => {
    show(100000)
    expect(screen.getByRole('heading', { name: 'Budget' })).toBeInTheDocument()
    expect(screen.queryByText(/automatic/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/No budget set/)).not.toBeInTheDocument()
    expect(
      screen.queryByRole('link', { name: 'Set your budget' }),
    ).not.toBeInTheDocument()
  })

  it('counts the items it had to leave out', () => {
    show(null, [SEED_PRODUCT_IDS.ugg, SEED_PRODUCT_IDS.tank])
    expect(
      screen.getByText(
        '3 items have no reference price, so they are not part of that total.',
      ),
    ).toBeInTheDocument()
  })

  it('never calls an overspend "over budget" when the budget is automatic', () => {
    const data = seedWith([], null)
    const summary = summarizeBudget({
      ...data,
      // Spent far more than everything on the list is worth.
      purchases: [{ ...data.purchases[0]!, paidCents: 900000 }],
    })
    render(
      <MemoryRouter>
        <BudgetStatus summary={summary} />
      </MemoryRouter>,
    )
    expect(screen.getByText(/Over the automatic budget by/)).toBeInTheDocument()
    expect(screen.queryByText(/Over budget by/)).not.toBeInTheDocument()
  })
})

describe('Set your budget link', () => {
  it('lands on Settings with the budget field focused', async () => {
    renderApp('/settings#budget')
    const field = await screen.findByLabelText('Total budget')
    expect(field).toHaveFocus()
  })

  it('does not steal focus when you open Settings normally', async () => {
    renderApp('/settings')
    const field = await screen.findByLabelText('Total budget')
    expect(field).not.toHaveFocus()
  })
})
