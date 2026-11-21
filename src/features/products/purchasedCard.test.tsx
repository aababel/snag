import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { DEFAULT_SETTINGS } from '../../domain'
import { makeProduct, makePurchase } from '../../shared/test/factories'
import { renderApp } from '../../shared/test/renderApp'
import { ProductCard } from './ProductCard'

const product = (over = {}) =>
  makeProduct({
    id: 'p1',
    listId: 'list_1',
    name: 'Revice TLC Jeans',
    status: 'purchased',
    referenceCents: 8800,
    targetCents: 5500,
    ...over,
  })

function card(
  p = product(),
  purchase = makePurchase({ productId: 'p1', paidCents: 6800 }),
) {
  render(
    <MemoryRouter>
      <ul>
        <ProductCard
          product={p}
          purchase={purchase}
          observations={[]}
          settings={DEFAULT_SETTINGS}
          today="2026-11-20"
        />
      </ul>
    </MemoryRouter>,
  )
  return screen.getByRole('listitem')
}

/** Text that React splits across elements ("Paid" + the amount). */
const line = (text: string) => (_: string, el: Element | null) =>
  el?.tagName === 'P' && el.textContent === text

describe('a purchased item card shows what was paid', () => {
  it('shows what you paid, the saving against the reference, and the date', () => {
    const item = card(
      product(),
      makePurchase({
        productId: 'p1',
        paidCents: 6800,
        purchasedOn: '2026-11-10',
      }),
    )
    expect(within(item).getByText(line('Paid $68.00'))).toBeInTheDocument()
    expect(within(item).getByText('Saved $20.00 vs $88.00')).toBeInTheDocument()
    expect(
      within(item).getByText(line('Bought Nov 10, 2026')),
    ).toBeInTheDocument()
  })

  it('says how far over the reference you paid', () => {
    const item = card(
      product(),
      makePurchase({ productId: 'p1', paidCents: 9200 }),
    )
    expect(within(item).getByText(line('Paid $92.00'))).toBeInTheDocument()
    expect(
      within(item).getByText('$4.00 over the reference price'),
    ).toBeInTheDocument()
  })

  it('says so when you paid exactly the reference price', () => {
    const item = card(
      product(),
      makePurchase({ productId: 'p1', paidCents: 8800 }),
    )
    expect(
      within(item).getByText('Paid the reference price'),
    ).toBeInTheDocument()
  })

  it('has no saving line without a reference price, and no date line without a date', () => {
    const item = card(
      product({ referenceCents: null }),
      makePurchase({ productId: 'p1', paidCents: 6800, purchasedOn: null }),
    )
    expect(within(item).getByText(line('Paid $68.00'))).toBeInTheDocument()
    expect(
      within(item).queryByText(/Saved|over the reference|reference price/),
    ).toBeNull()
    expect(within(item).queryByText(/Bought/)).toBeNull()
  })

  it('shows no target, reference, seen price, recommendation or buy-now badge', () => {
    const item = card()
    for (const gone of [
      /Target/,
      /^Reference/,
      /Seen/,
      /No price seen/,
      /Buy now/,
      /Consider/,
      /Wait/,
      /Unknown/,
    ]) {
      expect(within(item).queryByText(gone)).toBeNull()
    }
  })

  it('is marked Purchased with words and an icon, not by color alone, and is styled differently', () => {
    const item = card()
    const chip = within(item).getByText('Purchased')
    expect(chip.parentElement?.querySelector('svg')).not.toBeNull()
    expect(item.className).toMatch(/border-dashed/)
  })

  it('still links to the item page with the item name in its accessible name', () => {
    const item = card()
    const link = within(item).getByRole('link', { name: /^Revice TLC Jeans/ })
    expect(link).toHaveAttribute('href', '/lists/list_1/products/p1')
    expect(link).toHaveAccessibleName(/Paid \$68\.00/)
  })

  it('leaves a to-buy card as it was (target, reference, seen price, recommendation)', () => {
    render(
      <MemoryRouter>
        <ul>
          <ProductCard
            product={makeProduct({
              id: 'w1',
              name: 'Boots',
              targetCents: 5500,
              referenceCents: 8800,
            })}
            observations={[]}
            settings={DEFAULT_SETTINGS}
            today="2026-11-20"
          />
        </ul>
      </MemoryRouter>,
    )
    const item = screen.getByRole('listitem')
    expect(within(item).getByText(/Target/)).toBeInTheDocument()
    expect(within(item).getByText(/Reference/)).toBeInTheDocument()
    expect(within(item).getByText('No price seen yet')).toBeInTheDocument()
    expect(within(item).queryByText(/Paid/)).toBeNull()
  })
})

describe('the Bought section of a list', () => {
  it('shows the seeded backpack with what was paid and no recommendation', async () => {
    renderApp('/lists/list_christmas-2026')
    const heading = await screen.findByRole('heading', {
      name: 'Bought',
      level: 2,
    })
    const section = heading.closest('section') as HTMLElement
    expect(within(section).getByText(line('Paid $100.00'))).toBeInTheDocument()
    expect(
      within(section).getByText('Paid the reference price'),
    ).toBeInTheDocument()
    expect(within(section).queryByText(/Buy now|Target/)).toBeNull()
    // The to-buy section is unchanged.
    const toBuy = screen.getByRole('heading', {
      name: 'Still to buy',
      level: 2,
    })
    expect(
      within(toBuy.closest('section') as HTMLElement).getAllByText(/Target/)
        .length,
    ).toBeGreaterThan(0)
  })
})
