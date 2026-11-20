import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import type { Product } from '../../domain'
import { makeProduct } from '../../shared/test/factories'
import { ProductLink, retailerLabel, safeHttpUrl } from './RetailerLink'

function renderLink(overrides: Partial<Product>) {
  return render(
    <MemoryRouter>
      <ProductLink product={makeProduct(overrides)} />
    </MemoryRouter>,
  )
}

describe('safeHttpUrl', () => {
  it('accepts http and https and returns the text unchanged', () => {
    const url = 'https://shop.example/p/1?color=44&x=a+b%2Fc'
    expect(safeHttpUrl(url)).toBe(url)
    expect(safeHttpUrl('http://shop.example/p')).toBe('http://shop.example/p')
  })

  it.each([
    'javascript:alert(1)',
    'JaVaScRiPt:alert(1)',
    ' javascript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'file:///etc/passwd',
    'ftp://shop.example/p',
    'not a url',
    '',
    undefined,
  ])('rejects %s', (value) => {
    expect(safeHttpUrl(value)).toBeNull()
  })
})

describe('retailerLabel', () => {
  it('prefers the retailer name', () => {
    expect(
      retailerLabel(
        makeProduct({ retailer: 'Nordstrom', url: 'https://x.example/' }),
      ),
    ).toBe('Nordstrom')
  })

  it('falls back to the site name without www', () => {
    expect(
      retailerLabel(makeProduct({ url: 'https://www.aritzia.com/us/en/x' })),
    ).toBe('aritzia.com')
  })
})

describe('ProductLink', () => {
  it('shows a labelled link that opens safely in a new tab', () => {
    renderLink({
      name: 'UGG Mini',
      retailer: 'Nordstrom',
      url: 'https://www.nordstrom.com/s/ugg?color=1&b=2',
    })
    const link = screen.getByRole('link', {
      name: /View at Nordstrom for UGG Mini/,
    })
    expect(link).toHaveAttribute(
      'href',
      'https://www.nordstrom.com/s/ugg?color=1&b=2',
    )
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', 'noopener noreferrer')
    expect(link).toHaveAccessibleName(/opens in a new tab/)
  })

  it.each(['javascript:alert(1)', 'data:text/html,hi', 'ftp://x.example/a'])(
    'never renders %s as a link target',
    (url) => {
      const { container } = renderLink({ name: 'Bad', url })
      expect(container.querySelector(`a[href="${url}"]`)).toBeNull()
      expect(screen.queryByRole('link', { name: /View at/ })).toBeNull()
      // The way to fix it is offered instead.
      expect(screen.getByRole('link', { name: /Add link/ })).toBeInTheDocument()
    },
  )

  it('offers an Add link affordance to the edit form when there is no link', () => {
    renderLink({ id: 'p1', listId: 'l1', name: 'Backpack' })
    const add = screen.getByRole('link', { name: /Add link.*Backpack/ })
    expect(add).toHaveAttribute('href', '/lists/l1/products/p1/edit')
    expect(add).not.toHaveAttribute('target')
  })
})
