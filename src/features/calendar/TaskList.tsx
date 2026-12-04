import { CalendarCheck, CalendarClock, Tag, Trash2 } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router'
import { useData } from '../../data/DataProvider'
import { deleteTask, setTaskDone } from '../../data/mutations'
import type { Task, TaskKind } from '../../domain'
import { formatDate } from '../../domain/dates'
import { completedOn, isConfirmedPromotion } from './calendar'
import { RescheduleForm } from './RescheduleForm'

export const TASK_KIND_LABELS: Record<TaskKind, string> = {
  'price-check': 'Price check',
  purchase: 'Time to buy',
  custom: 'Reminder',
  promotion: 'Retailer promotion',
}

/** Told after a date changes, because the row may move to another list. */
export type OnRescheduled = (task: Task, dueOn: string | null) => void

/** Marks a row's date button so focus can follow a task that moved. */
export const DATE_BUTTON_ATTR = 'data-date-button'

/**
 * A checklist. Promotions you confirmed are labelled as such and show their
 * source; everything else is labelled as your own check, so a guess can never
 * pass for an official sale date.
 */
export function TaskList({
  tasks,
  showDate = false,
  onRescheduled,
}: {
  tasks: readonly Task[]
  showDate?: boolean
  onRescheduled: OnRescheduled
}) {
  return (
    <ul className="grid grid-cols-1 gap-2">
      {tasks.map((task) => (
        <TaskRow
          key={task.id}
          task={task}
          showDate={showDate}
          onRescheduled={onRescheduled}
        />
      ))}
    </ul>
  )
}

function TaskRow({
  task,
  showDate,
  onRescheduled,
}: {
  task: Task
  showDate: boolean
  onRescheduled: OnRescheduled
}) {
  const { data, commit } = useData()
  // A task can appear in two lists on one screen, so ids must be per instance.
  const checkboxId = useId()
  const product = task.productId
    ? data.products.find((p) => p.id === task.productId)
    : undefined
  const isPromotion = task.kind === 'promotion'
  const confirmed = isConfirmedPromotion(task)
  const Icon = confirmed ? Tag : CalendarCheck
  const finishedOn = task.done ? completedOn(task) : null
  const [editing, setEditing] = useState(false)
  const dateRef = useRef<HTMLButtonElement>(null)
  const wasEditing = useRef(false)
  // Closing the editor hands focus back to the button that opened it.
  useEffect(() => {
    if (wasEditing.current && !editing) dateRef.current?.focus()
    wasEditing.current = editing
  }, [editing])

  return (
    <li className="flex items-start gap-3 rounded-card border border-line bg-surface p-3">
      <input
        type="checkbox"
        id={checkboxId}
        checked={task.done}
        onChange={(e) => void commit(setTaskDone(task.id, e.target.checked))}
        className="mt-1 size-5 shrink-0 accent-accent"
      />
      <div className="min-w-0 flex-1">
        <label
          htmlFor={checkboxId}
          className={`block ${task.done ? 'text-muted line-through' : 'text-ink'}`}
        >
          {task.title}
        </label>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted">
          <span className="inline-flex items-center gap-1">
            <Icon aria-hidden="true" size={14} />
            {confirmed
              ? 'Confirmed promotion'
              : isPromotion
                ? 'Promotion, source not verified'
                : `My check: ${TASK_KIND_LABELS[task.kind].toLowerCase()}`}
          </span>
          {showDate && task.dueOn ? (
            <span>{formatDate(task.dueOn)}</span>
          ) : null}
          {product ? (
            <Link
              to={`/lists/${product.listId}/products/${product.id}`}
              className="min-w-0 underline underline-offset-2 [overflow-wrap:anywhere]"
            >
              {product.name}
            </Link>
          ) : null}
        </p>
        {isPromotion && task.sourceNote ? (
          <p className="mt-0.5 text-xs text-muted">Source: {task.sourceNote}</p>
        ) : null}
        {finishedOn ? (
          <p className="mt-0.5 text-xs text-muted">
            Completed {formatDate(finishedOn)}
          </p>
        ) : null}
        {editing ? (
          <RescheduleForm
            task={task}
            onSaved={(dueOn) => {
              setEditing(false)
              onRescheduled(task, dueOn)
            }}
            onCancel={() => setEditing(false)}
          />
        ) : null}
      </div>
      <button
        ref={dateRef}
        type="button"
        onClick={() => setEditing((open) => !open)}
        aria-expanded={editing}
        aria-label={`Change date: ${task.title}`}
        {...{ [DATE_BUTTON_ATTR]: task.id }}
        className="-my-2 flex size-touch shrink-0 items-center justify-center rounded-control text-muted hover:text-ink"
      >
        <CalendarClock aria-hidden="true" size={18} />
      </button>
      <button
        type="button"
        onClick={() => void commit(deleteTask(task.id))}
        aria-label={`Delete task: ${task.title}`}
        className="-m-2 flex size-touch shrink-0 items-center justify-center rounded-control text-muted hover:text-wait-fg"
      >
        <Trash2 aria-hidden="true" size={18} />
      </button>
    </li>
  )
}
