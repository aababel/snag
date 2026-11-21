import {
  CalendarCheck,
  ChevronLeft,
  ChevronRight,
  Plus,
  Tag,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useData } from '../../data/DataProvider'
import { formatDate, monthGrid, monthTitle } from '../../domain/dates'
import { useToday } from '../../shared/hooks/useToday'
import { Button } from '../../shared/ui/Button'
import { EmptyState } from '../../shared/ui/EmptyState'
import { PageHeader } from '../../shared/ui/PageHeader'
import { groupTasks, marksFor, tasksOn } from './calendar'
import { TaskForm } from './TaskForm'
import { TaskList } from './TaskList'

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

function describeMarks(own: number, promotions: number): string {
  const parts: string[] = []
  if (own > 0) parts.push(`${own} of your ${own === 1 ? 'check' : 'checks'}`)
  if (promotions > 0) {
    parts.push(
      `${promotions} confirmed ${promotions === 1 ? 'promotion' : 'promotions'}`,
    )
  }
  return parts.length > 0 ? `, ${parts.join(' and ')}` : ''
}

export function CalendarPage() {
  const { data } = useData()
  const today = useToday()
  const [selected, setSelected] = useState(today)
  const [view, setView] = useState(() => ({
    year: Number(today.slice(0, 4)),
    month: Number(today.slice(5, 7)),
  }))
  const [adding, setAdding] = useState(false)
  const addRef = useRef<HTMLButtonElement>(null)
  const wasAdding = useRef(false)
  // The "Add a task" button is replaced by the form while adding; hand focus
  // back to it when the form closes so keyboard users keep their place.
  useEffect(() => {
    if (wasAdding.current && !adding) addRef.current?.focus()
    wasAdding.current = adding
  }, [adding])

  const grid = monthGrid(view.year, view.month)
  const shiftMonth = (delta: number) =>
    setView(({ year, month }) => {
      const index = year * 12 + (month - 1) + delta
      return { year: Math.floor(index / 12), month: (index % 12) + 1 }
    })

  const dayTasks = tasksOn(data.tasks, selected)
  // Tasks on the selected day are already listed above, so leave them out here.
  const groups = groupTasks(
    data.tasks.filter((t) => t.dueOn !== selected),
    today,
  )

  return (
    <>
      <PageHeader
        title="Calendar"
        description="Your own price checks and reminders, plus any promotion a retailer has confirmed."
        action={
          adding ? null : (
            <Button ref={addRef} onClick={() => setAdding(true)}>
              <Plus aria-hidden="true" size={18} />
              Add a task
            </Button>
          )
        }
      />

      {adding ? (
        <TaskForm defaultDate={selected} onDone={() => setAdding(false)} />
      ) : null}

      <section aria-labelledby="month-heading" className="mb-8 max-w-prose">
        <div className="mb-2 flex items-center justify-between">
          <h2 id="month-heading" className="font-serif text-xl text-ink">
            {monthTitle(view.year, view.month)}
          </h2>
          <div className="flex">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              aria-label="Previous month"
              className="flex size-touch items-center justify-center rounded-control text-ink hover:bg-surface"
            >
              <ChevronLeft aria-hidden="true" size={20} />
            </button>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              aria-label="Next month"
              className="flex size-touch items-center justify-center rounded-control text-ink hover:bg-surface"
            >
              <ChevronRight aria-hidden="true" size={20} />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-7 text-center text-xs text-muted">
          {WEEKDAYS.map((d) => (
            <span key={d} className="py-1">
              {d}
            </span>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-px rounded-card border border-line bg-line">
          {grid.flat().map((cell) => {
            const marks = marksFor(data.tasks, cell.date)
            const isSelected = cell.date === selected
            return (
              <button
                key={cell.date}
                type="button"
                onClick={() => setSelected(cell.date)}
                aria-pressed={isSelected}
                aria-current={cell.date === today ? 'date' : undefined}
                aria-label={`${formatDate(cell.date)}${describeMarks(marks.own, marks.promotions)}`}
                className={`flex h-14 flex-col items-center justify-start gap-1 pt-1.5 text-sm ${
                  isSelected
                    ? 'bg-accent text-on-accent'
                    : cell.inMonth
                      ? 'bg-surface text-ink'
                      : 'bg-paper text-muted'
                } ${cell.date === today && !isSelected ? 'font-semibold underline underline-offset-4' : ''}`}
              >
                {Number(cell.date.slice(8))}
                <span
                  className="flex h-3 items-center gap-1"
                  aria-hidden="true"
                >
                  {marks.own > 0 ? <CalendarCheck size={12} /> : null}
                  {marks.promotions > 0 ? <Tag size={12} /> : null}
                </span>
              </button>
            )
          })}
        </div>
        <p className="mt-2 text-xs text-muted">
          <CalendarCheck aria-hidden="true" size={12} className="mr-1 inline" />
          Your own check or reminder.{' '}
          <Tag aria-hidden="true" size={12} className="mr-1 inline" />
          Promotion a retailer confirmed (with its source). Snag does not know
          retailer sale dates and never guesses them.
        </p>
      </section>

      <section aria-labelledby="day-heading" className="mb-10 max-w-prose">
        <h2 id="day-heading" className="mb-3 font-serif text-xl text-ink">
          {selected === today ? 'Today' : formatDate(selected)}
        </h2>
        {dayTasks.length > 0 ? (
          <TaskList tasks={dayTasks} />
        ) : (
          <p className="text-muted">
            Nothing planned for this day. Add a price check so you remember to
            look.
          </p>
        )}
      </section>

      {data.tasks.length === 0 ? (
        <EmptyState title="No tasks yet">
          Add a price check for an item you are watching, or a reminder to buy.
          They will line up here and on Home.
        </EmptyState>
      ) : (
        <>
          <TaskGroup title="Due today" tasks={groups.today} />
          <TaskGroup title="Overdue" tasks={groups.overdue} />
          <TaskGroup title="Coming up" tasks={groups.upcoming} />
          <TaskGroup title="No date" tasks={groups.undated} />
          <TaskGroup title="Done" tasks={groups.done} />
        </>
      )}
    </>
  )
}

function TaskGroup({
  title,
  tasks,
}: {
  title: string
  tasks: ReturnType<typeof groupTasks>['overdue']
}) {
  if (tasks.length === 0) return null
  return (
    <section className="mb-8 max-w-prose">
      <h2 className="mb-3 font-serif text-xl text-ink">{title}</h2>
      <TaskList tasks={tasks} showDate />
    </section>
  )
}
