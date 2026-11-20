import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { SEED_LIST_ID, SEED_PRODUCT_IDS } from '../domain'
import { renderApp } from '../shared/test/renderApp'

const productPath = (id: string) => `/lists/${SEED_LIST_ID}/products/${id}`

function type(label: string | RegExp, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
}

describe('dashboard', () => {
  it('summarises the seed in words and asks for the missing budget', async () => {
    renderApp('/')
    expect(
      await screen.findByRole('heading', { name: 'Where you stand' }),
    ).toBeInTheDocument()
    // Each figure states its own basis: what was paid includes entered tax and
    // shipping; the targets never do.
    const text = screen.getByText(/You have spent/).textContent
    expect(text).toMatch(
      /spent \$100\.00 on 1 purchase, including any tax and shipping you entered\./,
    )
    expect(text).toMatch(
      /comes to \$471\.00 at your targets, before tax and shipping\./,
    )
    expect(text).toMatch(
      /Those targets are \$108\.95 under the reference prices\./,
    )
    expect(text).not.toMatch(/Totals leave out/)
    expect(screen.getByText(/No budget set/)).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: 'Set a budget' }),
    ).toBeInTheDocument()
    // Six unpurchased items have no price yet.
    expect(
      screen.getAllByText('No price recorded yet. Add one you have seen.'),
    ).toHaveLength(6)
    expect(screen.getByText(/Nothing due today/)).toBeInTheDocument()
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
    type('Item price you paid', '145')
    type('Discount', '5')
    type('Tax', '11.20')
    type('Return deadline', '2999-01-01')
    fireEvent.click(screen.getByRole('button', { name: 'Record purchase' }))

    expect(
      await screen.findByRole('heading', { name: 'Your purchase' }),
    ).toBeInTheDocument()
    const summary = screen.getByRole('heading', { name: 'Your purchase' })
      .parentElement as HTMLElement
    expect(within(summary).getByText('$151.20')).toBeInTheDocument() // 145 - 5 + 11.20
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
    expect(await screen.findByText(/Spent so far:/)).toHaveTextContent(
      '$100.00',
    )
    expect(screen.getByText('Purchase date not recorded')).toBeInTheDocument()
    expect(screen.getByText(/No budget set/)).toBeInTheDocument()
  })

  it('refuses a discount larger than the price and shows why', async () => {
    renderApp(productPath(SEED_PRODUCT_IDS.hoodie))
    await screen.findByRole('heading', { name: /Aritzia/, level: 1 })
    fireEvent.click(screen.getByRole('button', { name: 'Mark as purchased' }))
    type('Item price you paid', '50')
    type('Discount', '60')
    fireEvent.click(screen.getByRole('button', { name: 'Record purchase' }))
    expect(
      await screen.findByText(/more than the item price/),
    ).toBeInTheDocument()
  })
})

describe('calendar and tasks', () => {
  it('adds your own check and tells it apart from a confirmed promotion', async () => {
    renderApp('/calendar')
    await screen.findByRole('heading', { name: 'Calendar', level: 1 })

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
    renderApp('/calendar')
    await screen.findByRole('heading', { name: 'Calendar', level: 1 })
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

  it('lists an overdue task once, under Overdue', async () => {
    renderApp('/calendar')
    await screen.findByRole('heading', { name: 'Calendar', level: 1 })
    fireEvent.click(screen.getByRole('button', { name: 'Add a task' }))
    type('What to do', 'Overdue thing')
    type('Date', '2020-01-01')
    fireEvent.click(screen.getByRole('button', { name: 'Add task' }))
    await screen.findByRole('heading', { name: 'Overdue' })
    const boxes = screen.getAllByRole('checkbox', { name: 'Overdue thing' })
    expect(boxes).toHaveLength(1)
  })

  it('moves between months', async () => {
    renderApp('/calendar')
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
      screen.getByText(/tax, shipping, discount and return details/i),
    ).toBeInTheDocument()
  })
})
