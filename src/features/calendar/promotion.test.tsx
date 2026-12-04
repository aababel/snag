import { fireEvent, screen, within } from '@testing-library/react'
import { createAppStore } from '../../app/appStore'
import { createSeedData } from '../../domain'
import { createMemoryAdapter } from '../../shared/storage'
import { fixedClock } from '../../shared/test/factories'
import { renderApp } from '../../shared/test/renderApp'

const promo = (id: string, title: string, sourceNote: string) => ({
  id,
  title,
  kind: 'promotion' as const,
  dueOn: '2999-11-27',
  productId: null,
  done: false,
  completedAt: null,
  sourceNote,
  createdAt: '2026-11-19T12:00:00.000Z',
})

describe('promotion labels', () => {
  it('only calls a promotion confirmed when its source is enough', async () => {
    const adapter = createMemoryAdapter()
    await createAppStore(adapter).write('data', {
      ...createSeedData(fixedClock),
      tasks: [
        promo('task_1', 'Real sale', 'Retailer email, Nov 15'),
        promo('task_2', 'Rumoured sale', 'sure'),
      ],
    })
    renderApp('/', adapter)
    await screen.findByRole('heading', { name: 'Home', level: 1 })

    expect(screen.getAllByText('Confirmed promotion')).toHaveLength(1)
    expect(
      screen.getByText(/Promotion, source not verified/),
    ).toBeInTheDocument()
  })

  it('will not save a promotion with a throwaway source note', async () => {
    renderApp('/')
    await screen.findByRole('heading', { name: 'Home', level: 1 })
    fireEvent.click(screen.getByRole('button', { name: 'Add a task' }))
    fireEvent.change(screen.getByLabelText('What to do'), {
      target: { value: 'Black Friday' },
    })
    fireEvent.change(screen.getByLabelText('Type'), {
      target: { value: 'promotion' },
    })
    fireEvent.change(screen.getByLabelText(/Where did the retailer/), {
      target: { value: 'yes' },
    })
    fireEvent.click(screen.getByRole('button', { name: /save|add task/i }))
    expect(
      await screen.findByText(/Add a link, or say who announced it/),
    ).toBeInTheDocument()
  })
})

describe('add a task: the date', () => {
  beforeEach(() => {
    // Only the clock is faked; timers stay real so async rendering still works.
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 10, 20, 12, 0, 0))
  })
  afterEach(() => vi.useRealTimers())

  const set = (label: string | RegExp, value: string) =>
    fireEvent.change(screen.getByLabelText(label), { target: { value } })

  async function openForm() {
    renderApp('/')
    fireEvent.click(await screen.findByRole('button', { name: 'Add a task' }))
  }

  it('is never pre-filled for a retailer promotion', async () => {
    await openForm()
    set('Type', 'promotion')
    expect(screen.getByLabelText('Date')).toHaveValue('')

    set('What to do', 'Holiday sale')
    set(/Where did the retailer/, 'Retailer email')
    fireEvent.click(screen.getByRole('button', { name: 'Add task' }))

    const undated = await screen.findByRole('heading', { name: 'No date' })
    expect(
      within(undated.closest('section') as HTMLElement).getByText(
        'Holiday sale',
      ),
    ).toBeInTheDocument()
  })

  it('starts on the selected day for your own tasks', async () => {
    renderApp('/')
    fireEvent.click(
      await screen.findByRole('button', { name: /^Nov 25, 2026/ }),
    )
    fireEvent.click(screen.getByRole('button', { name: 'Add a task' }))
    expect(screen.getByLabelText('Date')).toHaveValue('2026-11-25')

    set('Type', 'promotion')
    expect(screen.getByLabelText('Date')).toHaveValue('')
    set('Type', 'custom')
    expect(screen.getByLabelText('Date')).toHaveValue('2026-11-25')
  })

  it('keeps a date you typed yourself when the type changes', async () => {
    await openForm()
    set('Date', '2026-11-27')
    set('Type', 'promotion')
    expect(screen.getByLabelText('Date')).toHaveValue('2026-11-27')
    set('Type', 'custom')
    expect(screen.getByLabelText('Date')).toHaveValue('2026-11-27')
  })

  it('stays blank if you cleared it yourself', async () => {
    await openForm()
    set('Date', '')
    set('Type', 'custom')
    expect(screen.getByLabelText('Date')).toHaveValue('')
  })
})
