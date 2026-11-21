import { CalendarCheck, ChevronLeft, ChevronRight, Tag } from 'lucide-react'
import { useState } from 'react'
import type { Task } from '../../domain'
import { formatDate, monthGrid, monthTitle } from '../../domain/dates'
import { marksFor } from './calendar'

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

/** The month grid with dots for your own checks and confirmed promotions. */
export function CalendarGrid({
  tasks,
  today,
  selected,
  onSelect,
}: {
  tasks: readonly Task[]
  today: string
  selected: string
  onSelect: (date: string) => void
}) {
  const [view, setView] = useState(() => ({
    year: Number(selected.slice(0, 4)),
    month: Number(selected.slice(5, 7)),
  }))
  const grid = monthGrid(view.year, view.month)
  const shiftMonth = (delta: number) =>
    setView(({ year, month }) => {
      const index = year * 12 + (month - 1) + delta
      return { year: Math.floor(index / 12), month: (index % 12) + 1 }
    })

  return (
    <section aria-labelledby="month-heading" className="max-w-prose">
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

      {/* Edge to edge on a phone so each of the seven columns is 44px or wider. */}
      <div className="-mx-4 sm:mx-0">
        <div className="grid grid-cols-7 text-center text-xs text-muted">
          {WEEKDAYS.map((d) => (
            <span key={d} className="py-1">
              {d}
            </span>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-px border-y border-line bg-line sm:rounded-card sm:border">
          {grid.flat().map((cell) => {
            const marks = marksFor(tasks, cell.date)
            const isSelected = cell.date === selected
            return (
              <button
                key={cell.date}
                type="button"
                onClick={() => onSelect(cell.date)}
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
      </div>
      <p className="mt-2 text-xs text-muted">
        <CalendarCheck aria-hidden="true" size={12} className="mr-1 inline" />
        Your own check or reminder.{' '}
        <Tag aria-hidden="true" size={12} className="mr-1 inline" />
        Promotion a retailer confirmed (with its source). Snag does not know
        retailer sale dates and never guesses them.
      </p>
    </section>
  )
}
