import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { createAppStore } from '../../app/appStore'
import { createSeedData, parseSnagData, SEED_PRODUCT_IDS } from '../../domain'
import { createMemoryAdapter } from '../../shared/storage'
import { fixedClock } from '../../shared/test/factories'
import { renderApp } from '../../shared/test/renderApp'

describe('Edit a recorded purchase', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 11, 3, 12, 0, 0))
  })
  afterEach(() => vi.useRealTimers())

  /** The seeded hoodie: bought, with no price paid and no date on file. */
  async function openHoodie() {
    const adapter = createMemoryAdapter()
    const store = createAppStore(adapter)
    await store.write('data', createSeedData(fixedClock))
    renderApp(
      `/lists/list_christmas-2026/products/${SEED_PRODUCT_IDS.hoodie}`,
      adapter,
    )
    fireEvent.click(
      await screen.findByRole('button', { name: 'Edit purchase' }),
    )
    return async () => {
      const read = await store.read('data', parseSnagData)
      if (!read.ok || !read.value) throw new Error('unreadable')
      return read.value.purchases.find(
        (p) => p.productId === SEED_PRODUCT_IDS.hoodie,
      )
    }
  }

  const type = (label: string, value: string) =>
    fireEvent.change(screen.getByLabelText(label), { target: { value } })
  const click = (name: string) =>
    fireEvent.click(screen.getByRole('button', { name }))

  it('starts from what is on file and never guesses what is missing', async () => {
    await openHoodie()
    expect(screen.getByLabelText('Price you paid')).toHaveValue('')
    expect(screen.getByLabelText('Price you paid')).toHaveFocus()
    expect(screen.getByLabelText('Date you bought it')).toHaveValue('')
    expect(screen.getByLabelText('Retailer')).toHaveValue('Aritzia')
    expect(screen.queryByLabelText(/discount/i)).not.toBeInTheDocument()
  })

  it('requires the price paid, but lets an unknown date stay unknown', async () => {
    const saved = await openHoodie()
    click('Save changes')
    expect(screen.getByLabelText('Price you paid')).toBeInvalid()
    expect(screen.getByLabelText('Date you bought it')).toBeValid()

    type('Price you paid', '48')
    click('Save changes')
    const heading = await screen.findByRole('heading', {
      name: 'Your purchase',
    })
    await waitFor(() => expect(heading).toHaveFocus())
    expect(await saved()).toMatchObject({
      paidCents: 4800,
      purchasedOn: null,
    })
    const section = heading.closest('section') as HTMLElement
    expect(within(section).getAllByText('$48.00')).toHaveLength(2)
  })

  it('does not let a date that was on file be blanked', async () => {
    await openHoodie()
    type('Price you paid', '48')
    type('Date you bought it', '2026-12-01')
    click('Save changes')
    fireEvent.click(
      await screen.findByRole('button', { name: 'Edit purchase' }),
    )
    expect(screen.getByLabelText('Price you paid')).toHaveValue('48.00')
    type('Date you bought it', '')
    click('Save changes')
    expect(screen.getByLabelText('Date you bought it')).toBeInvalid()
  })

  it('cancelling changes nothing and returns focus to the Edit button', async () => {
    const saved = await openHoodie()
    type('Price you paid', '48')
    click('Cancel')
    expect(screen.getByRole('button', { name: 'Edit purchase' })).toHaveFocus()
    expect((await saved())?.paidCents).toBeNull()
  })
})
