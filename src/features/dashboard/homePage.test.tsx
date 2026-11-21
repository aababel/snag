import { fireEvent, screen } from '@testing-library/react'
import { renderApp } from '../../shared/test/renderApp'

const before = (a: HTMLElement, b: HTMLElement) =>
  Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)

describe('Home: tasks, attention, agenda and calendar in one page', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 10, 20, 12, 0, 0))
  })
  afterEach(() => vi.useRealTimers())

  const h2 = (name: string | RegExp) =>
    screen.getByRole('heading', { name, level: 2 })

  it("puts today's tasks and attention first, then the agenda, then the calendar (the phone order)", async () => {
    renderApp('/')
    await screen.findByRole('heading', { name: 'Home', level: 1 })
    // Plan an item for a later day so the agenda has a list of its own.
    fireEvent.click(screen.getByRole('button', { name: /^Nov 25, 2026/ }))
    const today = h2('Today')
    const attention = h2('Needs your attention')
    const day = h2('Nov 25, 2026')
    const month = h2('November 2026')
    expect(before(today, attention)).toBe(true)
    expect(before(attention, day)).toBe(true)
    expect(before(day, month)).toBe(true) // the calendar comes after the agenda
  })

  it('keeps every capability: add a task, a custom reminder, check-off, promotions', async () => {
    renderApp('/')
    await screen.findByRole('button', { name: 'Add a task' })
    expect(screen.getByRole('button', { name: 'Previous month' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Next month' })).toBeTruthy()
    expect(
      screen.getByText(/Snag does not know retailer sale dates/),
    ).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Add a task' }))
    // The form offers the reminder and promotion kinds.
    const type = screen.getByLabelText('Type') as HTMLSelectElement
    expect([...type.options].map((o) => o.text)).toEqual(
      expect.arrayContaining([
        'My check: reminder',
        'Retailer promotion (confirmed)',
      ]),
    )
  })

  it('shows no day list when the selected day is today, so nothing appears twice', async () => {
    renderApp('/')
    await screen.findByRole('heading', { name: 'Home', level: 1 })
    expect(screen.queryByRole('heading', { name: 'Nov 20, 2026' })).toBeNull()
  })

  it('has a friendly empty state with no tasks', async () => {
    renderApp('/')
    expect(await screen.findByText(/No tasks yet/)).toBeInTheDocument()
    expect(screen.getByText(/Nothing due today/)).toBeInTheDocument()
  })
})
