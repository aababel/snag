import { Plus } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useData } from '../../data/DataProvider'
import type { Task } from '../../domain'
import { formatDate } from '../../domain/dates'
import { useToday } from '../../shared/hooks/useToday'
import { Button } from '../../shared/ui/Button'
import { EmptyState } from '../../shared/ui/EmptyState'
import { PageHeader } from '../../shared/ui/PageHeader'
import { CalendarGrid } from '../calendar/CalendarGrid'
import { groupTasks, tasksOn } from '../calendar/calendar'
import { TaskForm } from '../calendar/TaskForm'
import { DoneSection } from '../calendar/DoneSection'
import {
  DATE_BUTTON_ATTR,
  TaskList,
  type OnRescheduled,
} from '../calendar/TaskList'
import { StatusChip } from '../products/StatusChip'
import { attentionItems, type AttentionKind } from './attention'

const CHIP_FOR: Partial<Record<AttentionKind, 'BUY_NOW' | 'UNKNOWN'>> = {
  'buy-now': 'BUY_NOW',
  'needs-price': 'UNKNOWN',
  'needs-target': 'UNKNOWN',
}

/** A `date` query parameter is honoured only when it is a real calendar date. */
function dateFromQuery(value: string | null): string | null {
  if (value === null || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
  const [y, m, d] = value.split('-').map(Number)
  const parsed = new Date(y!, m! - 1, d!)
  return parsed.getFullYear() === y &&
    parsed.getMonth() === m! - 1 &&
    parsed.getDate() === d
    ? value
    : null
}

/**
 * Home: what to do today (tasks, then shopping decisions), the agenda, and the
 * calendar. On a phone the agenda comes before the calendar; from the large
 * breakpoint the calendar sits beside it.
 */
export function HomePage() {
  const { data } = useData()
  const today = useToday()
  const [params] = useSearchParams()
  const [selected, setSelected] = useState(
    () => dateFromQuery(params.get('date')) ?? today,
  )
  const [adding, setAdding] = useState(false)
  const addRef = useRef<HTMLButtonElement>(null)
  const wasAdding = useRef(false)
  // The "Add a task" button is replaced by the form while adding; hand focus
  // back to it when the form closes so keyboard users keep their place.
  useEffect(() => {
    if (wasAdding.current && !adding) addRef.current?.focus()
    wasAdding.current = adding
  }, [adding])
  // A rescheduled task usually jumps to another list, which remounts its row.
  // Follow it with focus and say where it went.
  const [moved, setMoved] = useState<{ id: string; message: string } | null>(
    null,
  )
  useEffect(() => {
    if (!moved) return
    const button = document.querySelector<HTMLElement>(
      `[${DATE_BUTTON_ATTR}="${CSS.escape(moved.id)}"]`,
    )
    // The row can be out of sight (older than the Done list shows).
    ;(button ?? addRef.current)?.focus()
  }, [moved])
  const onRescheduled: OnRescheduled = (task: Task, dueOn) =>
    setMoved({
      id: task.id,
      message:
        dueOn === null
          ? `${task.title} no longer has a date.`
          : `${task.title} moved to ${formatDate(dueOn)}.`,
    })

  const attention = attentionItems(data, today)
  const groups = groupTasks(data.tasks, today)
  const dueNow = [...groups.overdue, ...groups.today]
  // The selected day gets its own list only when it is not today, which is
  // already shown above. Its tasks are left out of the groups below so nothing
  // appears twice.
  const showDay = selected !== today
  const dayTasks = tasksOn(data.tasks, selected)
  const agendaGroups = groupTasks(
    showDay ? data.tasks.filter((t) => t.dueOn !== selected) : data.tasks,
    today,
  )

  return (
    <>
      <PageHeader
        title="Home"
        description={formatDate(today)}
        action={
          adding ? null : (
            <Button ref={addRef} onClick={() => setAdding(true)}>
              <Plus aria-hidden="true" size={18} />
              Add a task
            </Button>
          )
        }
      />

      <p role="status" className="sr-only">
        {moved?.message}
      </p>

      {adding ? (
        <TaskForm defaultDate={selected} onDone={() => setAdding(false)} />
      ) : null}

      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)] lg:gap-10">
        <div className="min-w-0">
          <section
            aria-labelledby="today-heading"
            className="mb-10 max-w-prose"
          >
            <h2 id="today-heading" className="mb-3 font-serif text-xl text-ink">
              Today
            </h2>
            {dueNow.length > 0 ? (
              <TaskList tasks={dueNow} showDate onRescheduled={onRescheduled} />
            ) : (
              <p className="text-muted">
                Nothing due today. Use Add a task to plan a price check.
              </p>
            )}
          </section>

          <section aria-labelledby="attention-heading" className="mb-10">
            <h2
              id="attention-heading"
              className="mb-3 font-serif text-xl text-ink"
            >
              Needs your attention
            </h2>
            {data.products.length === 0 ? (
              <EmptyState title="Nothing to show yet">
                Start a list and add things you are eyeing. This is where you
                will see what is worth buying now.{' '}
                <Link
                  to="/lists"
                  className="text-accent underline underline-offset-4"
                >
                  Go to your lists
                </Link>
                .
              </EmptyState>
            ) : attention.length === 0 ? (
              <p className="text-muted">
                You are all caught up. Nothing needs a decision right now.
              </p>
            ) : (
              <ul className="grid max-w-prose grid-cols-1 gap-2">
                {attention.map((item) => (
                  <li key={item.key}>
                    <Link
                      to={`/lists/${item.listId}/products/${item.productId}`}
                      className="flex items-start justify-between gap-4 rounded-card border border-line bg-surface p-4 transition-colors hover:border-line-strong"
                    >
                      <span className="min-w-0">
                        <span className="block font-serif text-lg text-ink">
                          {item.productName}
                        </span>
                        <span className="block text-sm text-muted">
                          {item.message}
                        </span>
                      </span>
                      {CHIP_FOR[item.kind] ? (
                        <span className="shrink-0">
                          <StatusChip kind={CHIP_FOR[item.kind] ?? 'UNKNOWN'} />
                        </span>
                      ) : null}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <div className="mb-10">
            {showDay ? (
              <section
                aria-labelledby="day-heading"
                className="mb-8 max-w-prose"
              >
                <h2
                  id="day-heading"
                  className="mb-3 font-serif text-xl text-ink"
                >
                  {formatDate(selected)}
                </h2>
                {dayTasks.length > 0 ? (
                  <TaskList tasks={dayTasks} onRescheduled={onRescheduled} />
                ) : (
                  <p className="text-muted">
                    Nothing planned for this day. Add a price check so you
                    remember to look.
                  </p>
                )}
              </section>
            ) : null}
            <TaskGroup
              title="Coming up"
              tasks={agendaGroups.upcoming}
              onRescheduled={onRescheduled}
            />
            <TaskGroup
              title="No date"
              tasks={agendaGroups.undated}
              onRescheduled={onRescheduled}
            />
            {/* Not shown as empty when the selected day holds what is done. */}
            {agendaGroups.done.length > 0 || groups.done.length === 0 ? (
              <DoneSection
                tasks={agendaGroups.done}
                today={today}
                onRescheduled={onRescheduled}
              />
            ) : null}
            {data.tasks.length === 0 ? (
              <p className="max-w-prose text-muted">
                No tasks yet. Add a price check for an item you are watching, or
                a reminder to buy. They will line up here.
              </p>
            ) : null}
          </div>
        </div>

        <div className="min-w-0 pb-4 lg:sticky lg:top-8 lg:self-start">
          <CalendarGrid
            tasks={data.tasks}
            today={today}
            selected={selected}
            onSelect={setSelected}
          />
        </div>
      </div>
    </>
  )
}

function TaskGroup({
  title,
  tasks,
  onRescheduled,
}: {
  title: string
  tasks: readonly Task[]
  onRescheduled: OnRescheduled
}) {
  if (tasks.length === 0) return null
  return (
    <section className="mb-8 max-w-prose">
      <h2 className="mb-3 font-serif text-xl text-ink">{title}</h2>
      <TaskList tasks={tasks} showDate onRescheduled={onRescheduled} />
    </section>
  )
}
