import { screen, within } from '@testing-library/react'
import { createAppStore } from '../../app/appStore'
import { createSeedData, SEED_PRODUCT_IDS } from '../../domain'
import { addDays, toIsoDate } from '../../domain/dates'
import { createMemoryAdapter } from '../../shared/storage'
import { fixedClock } from '../../shared/test/factories'
import { renderApp } from '../../shared/test/renderApp'

describe('Returns closing soon (top of Purchases)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 10, 20, 12, 0, 0))
  })
  afterEach(() => vi.useRealTimers())

  async function withDeadline(returnDeadline: string | null) {
    const adapter = createMemoryAdapter()
    const data = createSeedData(fixedClock)
    await createAppStore(adapter).write('data', {
      ...data,
      // Only the backpack's, so one return window shows.
      purchases: data.purchases.map((p) =>
        p.productId === SEED_PRODUCT_IDS.backpack
          ? { ...p, returnDeadline }
          : p,
      ),
    })
    renderApp('/purchases', adapter)
    await screen.findByRole('heading', { name: 'Where you stand' })
  }

  it('lists a return window closing within 14 days, above Where you stand', async () => {
    await withDeadline(addDays(toIsoDate(new Date()), 5))
    const returns = screen.getByRole('heading', {
      name: 'Returns closing soon',
    })
    const stand = screen.getByRole('heading', { name: 'Where you stand' })
    expect(
      returns.compareDocumentPosition(stand) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(
      screen.getByText(/Return window closes Nov 25, 2026 \(in 5 days\)/),
    ).toBeInTheDocument()
    const section = returns.closest('section') as HTMLElement
    expect(
      within(section).getByRole('link', { name: /Supreme Fleece Backpack/ }),
    ).toBeInTheDocument()
  })

  it('is absent when nothing closes within 14 days', async () => {
    await withDeadline(addDays(toIsoDate(new Date()), 30))
    expect(screen.queryByText('Returns closing soon')).not.toBeInTheDocument()
  })
})
