import { fireEvent, screen } from '@testing-library/react'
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
    renderApp('/calendar', adapter)
    await screen.findByRole('heading', { name: 'Calendar', level: 1 })

    expect(screen.getAllByText('Confirmed promotion')).toHaveLength(1)
    expect(
      screen.getByText(/Promotion, source not verified/),
    ).toBeInTheDocument()
  })

  it('will not save a promotion with a throwaway source note', async () => {
    renderApp('/calendar')
    await screen.findByRole('heading', { name: 'Calendar', level: 1 })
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
