import { screen, within } from '@testing-library/react'
import { SEED_LIST_ID, SEED_PRODUCT_IDS } from '../../domain'
import { renderApp } from '../../shared/test/renderApp'

describe('retailer links in the app', () => {
  it('shows a link on each seeded card, "Add link" for the backpack, and no nested links', async () => {
    const { container } = renderApp(`/lists/${SEED_LIST_ID}`)
    await screen.findByRole('heading', { name: 'Christmas 2026', level: 1 })

    expect(screen.getAllByRole('link', { name: /^View at / })).toHaveLength(6)
    expect(
      screen.getByRole('link', {
        name: /View at Nordstrom.*UGG Classic Ultra Mini Platform/,
      }),
    ).toHaveAttribute('href', expect.stringContaining('nordstrom.com'))
    expect(
      screen.getByRole('link', { name: /View at aritzia\.com/ }),
    ).toBeTruthy()
    expect(
      screen.getAllByRole('link', {
        name: /Add link.*Supreme Fleece Backpack/,
      }),
    ).toHaveLength(1)
    expect(container.querySelector('a a')).toBeNull()
  })

  it('shows the link on the product detail page', async () => {
    renderApp(`/lists/${SEED_LIST_ID}/products/${SEED_PRODUCT_IDS.jeans}`)
    const heading = await screen.findByRole('heading', {
      name: 'Revice TLC Jeans',
      level: 1,
    })
    const header = heading.closest('header') as HTMLElement
    expect(
      within(header).getByRole('link', { name: /View at revicedenim\.com/ }),
    ).toHaveAttribute(
      'href',
      'https://www.revicedenim.com/products/tlc-optical-white?variant=42258800705559',
    )
  })
})
