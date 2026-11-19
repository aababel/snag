import type { Task } from '../../domain'
import { groupTasks, marksFor, tasksOn } from './calendar'

function task(overrides: Partial<Task>): Task {
  return {
    id: 'task_1',
    title: 'Check',
    kind: 'price-check',
    dueOn: null,
    productId: null,
    done: false,
    completedAt: null,
    sourceNote: null,
    createdAt: '2026-11-19T12:00:00.000Z',
    ...overrides,
  }
}

describe('groupTasks', () => {
  const tasks = [
    task({ id: 'a', title: 'Late', dueOn: '2026-11-10' }),
    task({ id: 'b', title: 'Now', dueOn: '2026-11-19' }),
    task({ id: 'c', title: 'Later', dueOn: '2026-11-27' }),
    task({ id: 'd', title: 'Someday' }),
    task({ id: 'e', title: 'Finished', dueOn: '2026-11-10', done: true }),
    task({ id: 'f', title: 'Earlier today', dueOn: '2026-11-19' }),
  ]
  const groups = groupTasks(tasks, '2026-11-19')

  it('separates overdue, today, upcoming, undated, and done', () => {
    expect(groups.overdue.map((t) => t.id)).toEqual(['a'])
    expect(groups.today.map((t) => t.id)).toEqual(['f', 'b'])
    expect(groups.upcoming.map((t) => t.id)).toEqual(['c'])
    expect(groups.undated.map((t) => t.id)).toEqual(['d'])
    expect(groups.done.map((t) => t.id)).toEqual(['e'])
  })

  it('never counts a completed task as overdue', () => {
    expect(groups.overdue.some((t) => t.done)).toBe(false)
  })
})

describe('tasksOn and marksFor', () => {
  const tasks = [
    task({ id: 'a', dueOn: '2026-11-27', kind: 'price-check' }),
    task({ id: 'b', dueOn: '2026-11-27', kind: 'custom' }),
    task({
      id: 'c',
      dueOn: '2026-11-27',
      kind: 'promotion',
      sourceNote: 'Retailer email',
    }),
    task({ id: 'd', dueOn: '2026-11-28' }),
  ]

  it('returns only that day', () => {
    expect(tasksOn(tasks, '2026-11-27').map((t) => t.id)).toEqual([
      'a',
      'b',
      'c',
    ])
    expect(tasksOn(tasks, '2026-12-01')).toEqual([])
  })

  it('keeps your own checks apart from confirmed promotions', () => {
    expect(marksFor(tasks, '2026-11-27')).toEqual({ own: 2, promotions: 1 })
    expect(marksFor(tasks, '2026-12-01')).toEqual({ own: 0, promotions: 0 })
  })
})
