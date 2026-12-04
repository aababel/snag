import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { createAppStore } from '../../app/appStore'
import { addTask, setTaskDone } from '../../data/mutations'
import { createSeedData } from '../../domain/seed'
import type { Task } from '../../domain'
import { createMemoryAdapter } from '../../shared/storage'
import { fixedClock } from '../../shared/test/factories'
import { renderApp } from '../../shared/test/renderApp'

function section(name: string) {
  return screen
    .getByRole('heading', { name, level: 2 })
    .closest('section') as HTMLElement
}

async function addThroughForm(
  title: string,
  options: { date?: string; promotion?: boolean } = {},
) {
  fireEvent.click(await screen.findByRole('button', { name: 'Add a task' }))
  fireEvent.change(screen.getByLabelText('What to do'), {
    target: { value: title },
  })
  if (options.promotion) {
    fireEvent.change(screen.getByLabelText('Type'), {
      target: { value: 'promotion' },
    })
    fireEvent.change(screen.getByLabelText(/Where did the retailer/), {
      target: { value: 'Retailer email' },
    })
  }
  if (options.date !== undefined) {
    fireEvent.change(screen.getByLabelText('Date'), {
      target: { value: options.date },
    })
  }
  fireEvent.click(screen.getByRole('button', { name: 'Add task' }))
  await screen.findByRole('checkbox', { name: title })
}

function openDate(title: string) {
  fireEvent.click(screen.getByRole('button', { name: `Change date: ${title}` }))
  return screen.getByLabelText('New date')
}

describe('Home: task dates and history', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 11, 3, 12, 0, 0))
  })
  afterEach(() => vi.useRealTimers())

  it('moves a rescheduled task between lists and calendar days', async () => {
    renderApp('/')
    await addThroughForm('Check boots', { date: '2026-12-01' })
    expect(
      within(section('Today')).getByText('Check boots'),
    ).toBeInTheDocument()

    const field = openDate('Check boots')
    expect(field).toHaveFocus()
    expect(field).toHaveValue('2026-12-01')
    fireEvent.change(field, { target: { value: '2026-12-10' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save date' }))

    await waitFor(() =>
      expect(
        within(section('Coming up')).getByText('Check boots'),
      ).toBeInTheDocument(),
    )
    expect(
      within(section('Today')).queryByText('Check boots'),
    ).not.toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Dec 10, 2026, 1 of your check' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Dec 1, 2026' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Change date: Check boots' }),
    ).toHaveFocus()
    expect(
      screen.getByText('Check boots moved to Dec 10, 2026.'),
    ).toBeInTheDocument()

    openDate('Check boots')
    fireEvent.click(screen.getByRole('button', { name: 'Clear date' }))
    await waitFor(() =>
      expect(
        within(section('No date')).getByText('Check boots'),
      ).toBeInTheDocument(),
    )
  })

  it('does not clear a date just because the field is empty', async () => {
    renderApp('/')
    await addThroughForm('Check boots', { date: '2026-12-03' })
    fireEvent.change(openDate('Check boots'), { target: { value: '' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save date' }))
    expect(
      screen.getByText('Pick a date, or use Clear date.'),
    ).toBeInTheDocument()
    fireEvent.keyDown(screen.getByLabelText('New date'), { key: 'Escape' })
    expect(screen.queryByLabelText('New date')).not.toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Change date: Check boots' }),
    ).toHaveFocus()
    expect(
      within(section('Today')).getByText('Check boots'),
    ).toBeInTheDocument()
  })

  it('never pre-fills a date for a promotion', async () => {
    renderApp('/')
    await addThroughForm('Holiday offer', {
      promotion: true,
      date: '2026-12-03',
    })
    expect(openDate('Holiday offer')).toHaveValue('')
  })

  it('says so when nothing is done', async () => {
    renderApp('/')
    expect(await screen.findByText(/Nothing completed yet/)).toBeInTheDocument()
  })

  it('shows when a task was completed', async () => {
    renderApp('/')
    await addThroughForm('Wrap gifts')
    fireEvent.click(screen.getByRole('checkbox', { name: 'Wrap gifts' }))
    await waitFor(() =>
      expect(
        within(section('Done')).getByText('Completed Dec 3, 2026'),
      ).toBeInTheDocument(),
    )
  })

  it('lists the last 30 days of done tasks and reveals older ones', async () => {
    let data = createSeedData(fixedClock)
    for (const [title, completed] of [
      ['Older job', new Date(2026, 9, 1, 12)],
      ['Last week job', new Date(2026, 10, 26, 12)],
      ['Yesterday job', new Date(2026, 11, 2, 12)],
    ] as const) {
      const clock = { nowIso: () => completed.toISOString() }
      const added = addTask({
        title,
        kind: 'custom',
        dueOn: null,
        productId: null,
        sourceNote: null,
      })(data, { clock })
      if (!added.ok) throw new Error(added.error)
      const task: Task = added.value.value
      const done = setTaskDone(task.id, true)(added.value.data, { clock })
      if (!done.ok) throw new Error(done.error)
      data = done.value.data
    }
    const adapter = createMemoryAdapter()
    const saved = await createAppStore(adapter).write('data', data)
    expect(saved.ok).toBe(true)
    renderApp('/', adapter)

    await screen.findByRole('checkbox', { name: 'Yesterday job' })
    const titles = () =>
      within(section('Done'))
        .getAllByRole('checkbox')
        .map((box) => box.closest('li')?.querySelector('label')?.textContent)
    expect(titles()).toEqual(['Yesterday job', 'Last week job'])

    fireEvent.click(screen.getByRole('button', { name: 'Show older (1)' }))
    expect(titles()).toEqual(['Yesterday job', 'Last week job', 'Older job'])
    fireEvent.click(screen.getByRole('button', { name: 'Hide older' }))
    expect(titles()).toEqual(['Yesterday job', 'Last week job'])
  })
})
