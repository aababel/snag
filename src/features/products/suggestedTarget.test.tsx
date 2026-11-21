import { fireEvent, screen, waitFor } from '@testing-library/react'
import { SEED_LIST_ID, SEED_PRODUCT_IDS } from '../../domain'
import { renderApp } from '../../shared/test/renderApp'

const listPath = `/lists/${SEED_LIST_ID}`
const jeans = `${listPath}/products/${SEED_PRODUCT_IDS.jeans}`

function type(label: string | RegExp, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
}
const click = (name: string | RegExp) =>
  fireEvent.click(screen.getByRole('button', { name }))

describe('suggested target on the item form', () => {
  it('shows a suggestion when the target is empty and fills it only on "Use this"', async () => {
    renderApp(`${listPath}/products/new`)
    await screen.findByRole('heading', { name: 'Add an item' })
    expect(
      screen.getByText('Add a reference price to get a suggested target.'),
    ).toBeInTheDocument()

    type('Reference price', '200')
    expect(screen.getByText('$160.00')).toBeInTheDocument()
    expect(
      screen.getByText('Reference price $200.00 minus 20%.'),
    ).toBeInTheDocument()
    // Not applied by itself.
    expect(screen.getByLabelText('Buy target')).toHaveValue('')

    click('Use this')
    expect(screen.getByLabelText('Buy target')).toHaveValue('160.00')
    // Now a target is set, so the suggestion steps aside.
    expect(screen.queryByText('Suggested target')).not.toBeInTheDocument()
  })

  it('can be ignored: typing your own target leaves it alone', async () => {
    renderApp(`${listPath}/products/new`)
    await screen.findByRole('heading', { name: 'Add an item' })
    type('Reference price', '200')
    type('Buy target', '150')
    expect(screen.queryByText('$160.00')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Buy target')).toHaveValue('150')
  })

  it('does not appear over an existing target until asked, and never overrides it by itself', async () => {
    renderApp(`${jeans}/edit`)
    await screen.findByRole('heading', { name: 'Edit item' })
    expect(screen.getByLabelText('Buy target')).toHaveValue('55.00')
    expect(screen.queryByText('Suggested target')).not.toBeInTheDocument()

    click('Suggest a target')
    expect(screen.getByText('$70.40')).toBeInTheDocument()
    expect(screen.getByLabelText('Buy target')).toHaveValue('55.00')

    click('Dismiss')
    expect(screen.queryByText('Suggested target')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Buy target')).toHaveValue('55.00')

    click('Suggest a target')
    click('Use this')
    expect(screen.getByLabelText('Buy target')).toHaveValue('70.40')
  })

  it('never uses the words "expected sale price"', async () => {
    const { container } = renderApp(`${jeans}/edit`)
    await screen.findByRole('heading', { name: 'Edit item' })
    click('Suggest a target')
    expect(container.textContent).not.toMatch(/expected sale|will go on sale/i)
  })
})

describe('suggested target on the item page', () => {
  it('stays hidden over an existing target, and "Use this" saves the new target', async () => {
    renderApp(jeans)
    await screen.findByRole('heading', { name: 'Revice TLC Jeans', level: 1 })
    expect(screen.queryByText('Suggested target')).not.toBeInTheDocument()

    click('Suggest a target')
    expect(screen.getByText('$70.40')).toBeInTheDocument()
    click('Use this')

    await waitFor(() =>
      expect(
        screen.getByText('Buy target').nextElementSibling,
      ).toHaveTextContent('$70.40'),
    )
  })

  it('offers itself straight away for an item with no target', async () => {
    renderApp(`${listPath}/products/new`)
    await screen.findByRole('heading', { name: 'Add an item' })
    type('Name', 'Scarf')
    type('Reference price', '50')
    click('Add item')
    await screen.findByRole('heading', { name: 'Scarf', level: 1 })
    expect(screen.getByText('$40.00')).toBeInTheDocument()
    click('Use this')
    await waitFor(() =>
      expect(
        screen.getByText('Buy target').nextElementSibling,
      ).toHaveTextContent('$40.00'),
    )
  })
})

describe('suggestion discount setting', () => {
  it('is editable, validated 1 to 90, and drives the suggestion', async () => {
    renderApp('/settings')
    await screen.findByRole('heading', { name: 'Budget and recommendations' })
    const label = /percent below the reference price/
    expect(screen.getByLabelText(label)).toHaveValue('20')

    for (const bad of ['0', '91', '12.5', '', 'abc']) {
      type(label, bad)
      click('Save settings')
      expect(
        await screen.findByText('Enter a whole number from 1 to 90.'),
      ).toBeInTheDocument()
    }

    type(label, '25')
    click('Save settings')
    expect(await screen.findByText('Saved.')).toBeInTheDocument()
  })
})

describe('item page empty price history', () => {
  it('does not tell you to add a price below on an item that cannot take one', async () => {
    renderApp(`${listPath}/products/${SEED_PRODUCT_IDS.backpack}`)
    await screen.findByRole('heading', {
      name: 'Supreme Fleece Backpack',
      level: 1,
    })
    expect(screen.queryByText(/add it below/i)).not.toBeInTheDocument()
    expect(screen.getByText(/No prices were recorded/i)).toBeInTheDocument()
  })

  it('still invites a price on an item you are shopping for', async () => {
    renderApp(jeans)
    await screen.findByRole('heading', { name: 'Revice TLC Jeans', level: 1 })
    expect(screen.getByText(/add it below/i)).toBeInTheDocument()
  })
})
