import { screen, within } from '@testing-library/react'
import { createAppStore } from '../../app/appStore'
import { createSeedData, SEED_LIST_ID, SEED_PRODUCT_IDS } from '../../domain'
import { createMemoryAdapter } from '../../shared/storage'
import {
  fixedClock,
  makeProduct,
  makePurchase,
} from '../../shared/test/factories'
import { renderApp } from '../../shared/test/renderApp'

const figure = (label: string) =>
  screen.getByText(label).nextElementSibling as HTMLElement

describe('a list page shows Spent and Saved for that list only', () => {
  it('on the seed list: $100.00 spent and $0.00 saved (the backpack)', async () => {
    renderApp(`/lists/${SEED_LIST_ID}`)
    const heading = await screen.findByRole('heading', {
      name: 'Spent and saved in this list',
    })
    const section = heading.closest('section') as HTMLElement
    expect(
      within(section).getByText('Spent').nextElementSibling,
    ).toHaveTextContent('$100.00')
    expect(
      within(section).getByText('Saved').nextElementSibling,
    ).toHaveTextContent('$0.00')
  })

  it('does not include another list, and says "Over reference" for a net overspend', async () => {
    const adapter = createMemoryAdapter()
    const seed = createSeedData(fixedClock)
    await createAppStore(adapter).write('data', {
      ...seed,
      lists: [
        ...seed.lists,
        { id: 'list_two', name: 'Birthdays', createdAt: fixedClock.nowIso() },
      ],
      products: [
        ...seed.products,
        makeProduct({
          id: 'b1',
          listId: 'list_two',
          status: 'purchased',
          referenceCents: 5000,
        }),
        makeProduct({
          id: 'b2',
          listId: 'list_two',
          status: 'purchased',
          referenceCents: null,
        }),
      ],
      purchases: [
        ...seed.purchases,
        makePurchase({
          id: 'pb1',
          productId: 'b1',
          paidCents: 6200,
          taxCents: 100,
        }),
        makePurchase({ id: 'pb2', productId: 'b2', paidCents: 900 }),
      ],
    })
    renderApp('/lists/list_two', adapter)
    await screen.findByRole('heading', { name: 'Spent and saved in this list' })
    expect(figure('Spent')).toHaveTextContent('$72.00') // 62 + 1 tax + 9, not the backpack
    expect(figure('Over reference')).toHaveTextContent('$12.00')
    expect(screen.queryByText('Saved')).not.toBeInTheDocument()
    expect(
      screen.getByText(
        '1 purchased item has no reference price, so it was not counted in what you saved.',
      ),
    ).toBeInTheDocument()
  })

  it('shows $0 and $0 with a friendly line for a list with no purchases', async () => {
    const adapter = createMemoryAdapter()
    const seed = createSeedData(fixedClock)
    await createAppStore(adapter).write('data', {
      ...seed,
      lists: [
        ...seed.lists,
        { id: 'list_new', name: 'Wishlist', createdAt: fixedClock.nowIso() },
      ],
    })
    renderApp('/lists/list_new', adapter)
    await screen.findByRole('heading', { name: 'Spent and saved in this list' })
    expect(figure('Spent')).toHaveTextContent('$0.00')
    expect(figure('Saved')).toHaveTextContent('$0.00')
    expect(screen.getByText(/Nothing bought yet/)).toBeInTheDocument()
  })

  it('has no budget, to-go table or returns on the list page', async () => {
    renderApp(`/lists/${SEED_LIST_ID}`)
    await screen.findByRole('heading', { name: 'Spent and saved in this list' })
    expect(screen.queryByText(/Budget/)).not.toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(SEED_PRODUCT_IDS.backpack).toBeTruthy()
  })
})
