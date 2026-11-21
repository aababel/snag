import { fireEvent, screen, within } from '@testing-library/react'
import { renderApp } from '../../shared/test/renderApp'

function type(label: string | RegExp, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
}

describe('Home: what is visible when another day is selected', () => {
  beforeEach(() => {
    // Only the clock is faked; timers stay real so async rendering still works.
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 10, 20, 12, 0, 0))
  })
  afterEach(() => vi.useRealTimers())

  async function addTodayTask() {
    renderApp('/')
    fireEvent.click(await screen.findByRole('button', { name: 'Add a task' }))
    type('What to do', 'Look at the UGGs')
    fireEvent.click(screen.getByRole('button', { name: 'Add task' }))
    await screen.findByRole('heading', { name: 'Today', level: 2 })
  }

  it("still shows today's open tasks after you pick a different day", async () => {
    await addTodayTask()
    expect(screen.getByText('Look at the UGGs')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /^Nov 25, 2026/ }))
    expect(
      await screen.findByRole('heading', { name: 'Nov 25, 2026', level: 2 }),
    ).toBeInTheDocument()

    // The task is due today, not on the selected day; it must not vanish.
    expect(screen.getByText('Look at the UGGs')).toBeInTheDocument()
    const today = screen.getByRole('heading', { name: 'Today', level: 2 })
    expect(
      within(today.closest('section') as HTMLElement).getByText(
        'Look at the UGGs',
      ),
    ).toBeInTheDocument()
  })

  it('does not list the same task twice when its day is selected', async () => {
    await addTodayTask()
    expect(screen.getAllByText('Look at the UGGs')).toHaveLength(1)
  })

  it('keeps a completed task out of Today and shows it under Done', async () => {
    await addTodayTask()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Look at the UGGs' }))
    fireEvent.click(screen.getByRole('button', { name: /^Nov 25, 2026/ }))
    const done = await screen.findByRole('heading', {
      name: 'Done',
      level: 2,
    })
    expect(
      within(done.closest('section') as HTMLElement).getByText(
        'Look at the UGGs',
      ),
    ).toBeInTheDocument()
  })
})
