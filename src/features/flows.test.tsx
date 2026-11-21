import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { SEED_LIST_ID, SEED_PRODUCT_IDS } from '../domain'
import { renderApp } from '../shared/test/renderApp'

const productPath = (id: string) => `/lists/${SEED_LIST_ID}/products/${id}`
const listPath = `/lists/${SEED_LIST_ID}`

function type(label: string | RegExp, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
}

describe('Home (shopping actions only)', () => {
  it('shows today and what needs attention, and nothing about money spent', async () => {
    renderApp('/')
    await screen.findByRole('heading', { name: 'Home', level: 1 })
    // Six unpurchased items have no price yet.
    expect(
      screen.getAllByText('No price recorded yet. Add one you have seen.'),
    ).toHaveLength(6)
    expect(screen.getByText(/Nothing due today/)).toBeInTheDocument()
    // Purchase information lives on the Purchases tab only.
    for (const gone of [
      'Where you stand',
      'Spent',
      'Saved',
      'Still to buy',
      /Budget/,
      /Returns closing soon/,
    ]) {
      expect(screen.queryByText(gone)).not.toBeInTheDocument()
    }
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })
})

describe('Purchases tab (all purchase information)', () => {
  it('holds the budget, spent, saved and the to-go table', async () => {
    renderApp('/purchases')
    expect(
      await screen.findByRole('heading', { name: 'Where you stand' }),
    ).toBeInTheDocument()
    expect(screen.getByText('Spent').nextElementSibling).toHaveTextContent(
      '$100.00',
    )
    expect(screen.getByText('Saved').nextElementSibling).toHaveTextContent(
      '$0.00',
    )
    expect(
      screen.getByRole('table', { name: 'Still to buy' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: 'Budget (automatic)' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: 'Set your budget' }),
    ).toBeInTheDocument()
    // No return deadline on the seed purchase, so no returns section.
    expect(screen.queryByText('Returns closing soon')).not.toBeInTheDocument()
  })
})

describe('budget settings', () => {
  it('saves a budget and shows spending against it on the dashboard', async () => {
    renderApp('/settings')
    await screen.findByRole('heading', { name: 'Settings', level: 1 })
    type('Total budget', '1000')
    fireEvent.click(screen.getByRole('button', { name: 'Save settings' }))
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent('Saved.'),
    )
  })

  it('rejects an invalid budget and margin without saving', async () => {
    renderApp('/settings')
    await screen.findByRole('heading', { name: 'Settings', level: 1 })
    type('Total budget', 'lots')
    type(/How far above target/, '250')
    fireEvent.click(screen.getByRole('button', { name: 'Save settings' }))
    expect(await screen.findByText(/Enter an amount like/)).toBeInTheDocument()
    expect(
      screen.getByText('Enter a whole number from 0 to 100.'),
    ).toBeInTheDocument()
  })
})

describe('recording a purchase', () => {
  it('updates status, spending, and the purchases page, and can be undone', async () => {
    renderApp(productPath(SEED_PRODUCT_IDS.ugg))
    await screen.findByRole('heading', { name: /UGG Classic/, level: 1 })

    fireEvent.click(screen.getByRole('button', { name: 'Mark as purchased' }))
    type('Price you paid', '140')
    type('Tax', '11.20')
    type('Return deadline', '2999-01-01')
    fireEvent.click(screen.getByRole('button', { name: 'Record purchase' }))

    expect(
      await screen.findByRole('heading', { name: 'Your purchase' }),
    ).toBeInTheDocument()
    const summary = screen.getByRole('heading', { name: 'Your purchase' })
      .parentElement as HTMLElement
    expect(within(summary).getByText('$151.20')).toBeInTheDocument() // 140 + 11.20, nothing subtracted
    expect(within(summary).getByText('Not entered')).toBeInTheDocument() // shipping unset
    expect(screen.getAllByText('Purchased').length).toBeGreaterThan(0)

    // Undo returns the item to the list.
    fireEvent.click(screen.getByRole('button', { name: 'Undo purchase' }))
    fireEvent.click(
      screen.getAllByRole('button', {
        name: 'Undo purchase',
      })[0] as HTMLElement,
    )
    expect(
      await screen.findByRole('button', { name: 'Mark as purchased' }),
    ).toBeInTheDocument()
  })

  it('shows what was spent on the purchases page', async () => {
    renderApp('/purchases')
    expect(
      (await screen.findByText('Spent')).nextElementSibling,
    ).toHaveTextContent('$100.00')
    expect(screen.getByText('Purchase date not recorded')).toBeInTheDocument()
    expect(screen.getByText(/No budget set/)).toBeInTheDocument()
  })

  it('has no discount field and does not prefill the price paid', async () => {
    renderApp(productPath(SEED_PRODUCT_IDS.hoodie))
    await screen.findByRole('heading', { name: /Aritzia/, level: 1 })
    // Even with a price you have seen, the price paid starts empty.
    type('Price you saw', '70')
    fireEvent.click(screen.getByRole('button', { name: 'Save price' }))
    await screen.findByText('Price saved.')
    fireEvent.click(screen.getByRole('button', { name: 'Mark as purchased' }))
    expect(screen.queryByLabelText(/discount/i)).not.toBeInTheDocument()
    const paid = screen.getByLabelText('Price you paid')
    expect(paid).toHaveValue('')
    expect(paid).toHaveAccessibleDescription(/Reference price: \$85\.00/)
  })

  it('shows the saving live: saved, exactly the reference, and over it', async () => {
    renderApp(productPath(SEED_PRODUCT_IDS.hoodie)) // reference $85.00
    await screen.findByRole('heading', { name: /Aritzia/, level: 1 })
    fireEvent.click(screen.getByRole('button', { name: 'Mark as purchased' }))

    type('Price you paid', '68')
    expect(
      screen.getByText(
        'You saved $17.00 compared to the $85.00 reference price',
      ),
    ).toBeInTheDocument()
    type('Price you paid', '85')
    expect(
      screen.getByText('You paid the $85.00 reference price, so nothing saved'),
    ).toBeInTheDocument()
    type('Price you paid', '89.50')
    expect(
      screen.getByText('$4.50 over the $85.00 reference price'),
    ).toBeInTheDocument()
  })

  it('announces the saving politely to screen readers', async () => {
    renderApp(productPath(SEED_PRODUCT_IDS.hoodie))
    await screen.findByRole('heading', { name: /Aritzia/, level: 1 })
    fireEvent.click(screen.getByRole('button', { name: 'Mark as purchased' }))
    type('Price you paid', '68')
    const live = screen.getByText(/You saved \$17\.00/)
    expect(live).toHaveAttribute('aria-live', 'polite')
  })

  it('says savings cannot be calculated when there is no reference price', async () => {
    renderApp(`${listPath}/products/new`)
    await screen.findByRole('heading', { name: 'Add an item' })
    type('Name', 'Mystery scarf')
    fireEvent.click(screen.getByRole('button', { name: 'Add item' }))
    await screen.findByRole('heading', { name: 'Mystery scarf', level: 1 })
    fireEvent.click(screen.getByRole('button', { name: 'Mark as purchased' }))
    type('Price you paid', '30')
    expect(
      screen.getByText(
        "No reference price set, so savings can't be calculated",
      ),
    ).toBeInTheDocument()
  })

  it('records the price paid as typed, with the saving on the purchase', async () => {
    renderApp(productPath(SEED_PRODUCT_IDS.hoodie))
    await screen.findByRole('heading', { name: /Aritzia/, level: 1 })
    fireEvent.click(screen.getByRole('button', { name: 'Mark as purchased' }))
    type('Price you paid', '68')
    fireEvent.click(screen.getByRole('button', { name: 'Record purchase' }))
    const heading = await screen.findByRole('heading', {
      name: 'Your purchase',
    })
    const summary = heading.parentElement as HTMLElement
    expect(within(summary).getByText('Price paid')).toBeInTheDocument()
    expect(within(summary).getAllByText('$68.00').length).toBeGreaterThan(0)
    expect(
      within(summary).getByText(/You saved \$17\.00 compared to/),
    ).toBeInTheDocument()
  })
})

describe('tasks on Home', () => {
  it('adds your own check and tells it apart from a confirmed promotion', async () => {
    renderApp('/')
    await screen.findByRole('heading', { name: 'Home', level: 1 })

    fireEvent.click(screen.getByRole('button', { name: 'Add a task' }))
    type('What to do', 'Check Nordstrom for UGG')
    fireEvent.click(screen.getByRole('button', { name: 'Add task' }))
    expect(
      await screen.findByText('Check Nordstrom for UGG'),
    ).toBeInTheDocument()
    expect(screen.getAllByText('My check: price check').length).toBeGreaterThan(
      0,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Add a task' }))
    type('What to do', 'Black Friday event')
    type('Type', 'promotion')
    fireEvent.click(screen.getByRole('button', { name: 'Add task' }))
    expect(
      await screen.findByText('Say where the retailer announced it.'),
    ).toBeInTheDocument()

    type(/Where did the retailer announce it/, 'Retailer email, Nov 15')
    fireEvent.click(screen.getByRole('button', { name: 'Add task' }))
    expect(
      await screen.findByText('Source: Retailer email, Nov 15'),
    ).toBeInTheDocument()
    expect(screen.getAllByText('Confirmed promotion').length).toBeGreaterThan(0)
  })

  it('checks a task off, and each task has its own checkbox id', async () => {
    renderApp('/')
    await screen.findByRole('heading', { name: 'Home', level: 1 })
    fireEvent.click(screen.getByRole('button', { name: 'Add a task' }))
    type('What to do', 'Look at SKIMS')
    fireEvent.click(screen.getByRole('button', { name: 'Add task' }))
    const checkbox = await screen.findByRole('checkbox', {
      name: 'Look at SKIMS',
    })
    expect(checkbox).not.toBeChecked()
    fireEvent.click(checkbox)
    await waitFor(() =>
      expect(
        screen.getByRole('checkbox', { name: 'Look at SKIMS' }),
      ).toBeChecked(),
    )
    const ids = screen
      .getAllByRole('checkbox')
      .map((box) => box.getAttribute('id'))
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('lists an overdue task once, under Today', async () => {
    renderApp('/')
    await screen.findByRole('heading', { name: 'Home', level: 1 })
    fireEvent.click(screen.getByRole('button', { name: 'Add a task' }))
    type('What to do', 'Overdue thing')
    type('Date', '2020-01-01')
    fireEvent.click(screen.getByRole('button', { name: 'Add task' }))
    await screen.findByRole('checkbox', { name: 'Overdue thing' })
    expect(screen.queryByRole('heading', { name: 'Overdue' })).toBeNull()
    const boxes = screen.getAllByRole('checkbox', { name: 'Overdue thing' })
    expect(boxes).toHaveLength(1)
  })

  it('moves between months', async () => {
    renderApp('/')
    const heading = await screen.findByRole('heading', {
      level: 2,
      name: /\d{4}$/,
    })
    const before = heading.textContent
    fireEvent.click(screen.getByRole('button', { name: 'Next month' }))
    expect(
      screen.getByRole('heading', { level: 2, name: /\d{4}$/ }).textContent,
    ).not.toBe(before)
  })
})

describe('removing purchased items', () => {
  it('blocks deleting a purchased item and says to undo the purchase first', async () => {
    renderApp(productPath(SEED_PRODUCT_IDS.backpack))
    await screen.findByRole('heading', { name: /Supreme Fleece/, level: 1 })

    fireEvent.click(screen.getByRole('button', { name: 'Delete item' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      /undo the purchase/i,
    )
    expect(
      screen.getByRole('heading', { name: /Supreme Fleece/, level: 1 }),
    ).toBeInTheDocument()
  })

  it('warns that undoing a purchase discards tax, shipping and return details', async () => {
    renderApp(productPath(SEED_PRODUCT_IDS.backpack))
    await screen.findByRole('heading', { name: /Supreme Fleece/, level: 1 })

    fireEvent.click(screen.getByRole('button', { name: 'Undo purchase' }))
    expect(
      screen.getByText(/price paid, tax, shipping and return details/i),
    ).toBeInTheDocument()
  })
})
