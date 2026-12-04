import type { Task } from '../../domain'
import {
  groupTasks,
  isConfirmedPromotion,
  isSourceNoteEnough,
  marksFor,
  splitDone,
  tasksOn,
} from './calendar'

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

describe('completed tasks', () => {
  // Local times, so the calendar date is the same in every time zone.
  const at = (month: number, day: number, hour = 12) =>
    new Date(2026, month - 1, day, hour).toISOString()
  const finished = (id: string, completedAt: string | null, dueOn = null) =>
    task({ id, title: id, done: true, completedAt, dueOn })

  it('orders Done newest first by completion time, not due date', () => {
    const groups = groupTasks(
      [
        task({
          id: 'old',
          done: true,
          completedAt: at(11, 1),
          dueOn: '2026-11-30',
        }),
        task({
          id: 'new',
          done: true,
          completedAt: at(11, 19, 15),
          dueOn: '2026-11-02',
        }),
        finished('unrecorded', null),
        finished('earlier-that-day', at(11, 19, 9)),
      ],
      '2026-11-19',
    )
    expect(groups.done.map((t) => t.id)).toEqual([
      'new',
      'earlier-that-day',
      'old',
      'unrecorded',
    ])
  })

  it('treats the last 30 calendar days, today included, as recent', () => {
    const { recent, older } = splitDone(
      [
        finished('today', at(12, 3, 0)),
        finished('day-29', at(11, 4, 0)),
        finished('day-30', at(11, 3, 23)),
        finished('unrecorded', null),
      ],
      '2026-12-03',
    )
    expect(recent.map((t) => t.id)).toEqual(['today', 'day-29'])
    expect(older.map((t) => t.id)).toEqual(['day-30', 'unrecorded'])
  })
})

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

describe('what counts as a confirmed promotion', () => {
  it('accepts a link, or a note of a few real words', () => {
    for (const note of [
      'https://example.com/sale',
      'see http://x.co/a',
      'Retailer email',
      'Nordstrom homepage banner',
    ]) {
      expect(isSourceNoteEnough(note)).toBe(true)
    }
  })

  it('rejects empty, one-word and very short notes', () => {
    for (const note of ['', '   ', 'yes', 'confirmed', 'idk maybe', 'a b c']) {
      expect(isSourceNoteEnough(note)).toBe(false)
    }
  })

  it('only promotions with enough of a source are confirmed', () => {
    const base = task({ kind: 'promotion' })
    expect(
      isConfirmedPromotion({ ...base, sourceNote: 'Retailer email' }),
    ).toBe(true)
    expect(isConfirmedPromotion({ ...base, sourceNote: 'sure' })).toBe(false)
    expect(
      isConfirmedPromotion({
        ...task({ kind: 'price-check' }),
        sourceNote: 'Retailer email',
      }),
    ).toBe(false)
  })

  it('counts a promotion with a weak source as your own check on the calendar', () => {
    const tasks = [
      task({
        id: 'p',
        dueOn: '2026-11-27',
        kind: 'promotion',
        sourceNote: 'sure',
      }),
    ]
    expect(marksFor(tasks, '2026-11-27')).toEqual({ own: 1, promotions: 0 })
  })
})
