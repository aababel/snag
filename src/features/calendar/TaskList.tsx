import { CalendarCheck, Tag, Trash2 } from 'lucide-react'
import { useId } from 'react'
import { Link } from 'react-router'
import { useData } from '../../data/DataProvider'
import { deleteTask, setTaskDone } from '../../data/mutations'
import type { Task, TaskKind } from '../../domain'
import { formatDate } from '../../domain/dates'
import { isConfirmedPromotion } from './calendar'

export const TASK_KIND_LABELS: Record<TaskKind, string> = {
  'price-check': 'Price check',
  purchase: 'Time to buy',
  custom: 'Reminder',
  promotion: 'Retailer promotion',
}

/**
 * A checklist. Promotions you confirmed are labelled as such and show their
 * source; everything else is labelled as your own check, so a guess can never
 * pass for an official sale date.
 */
export function TaskList({
  tasks,
  showDate = false,
}: {
  tasks: readonly Task[]
  showDate?: boolean
}) {
  return (
    <ul className="grid grid-cols-1 gap-2">
      {tasks.map((task) => (
        <TaskRow key={task.id} task={task} showDate={showDate} />
      ))}
    </ul>
  )
}

function TaskRow({ task, showDate }: { task: Task; showDate: boolean }) {
  const { data, commit } = useData()
  // A task can appear in two lists on one screen, so ids must be per instance.
  const checkboxId = useId()
  const product = task.productId
    ? data.products.find((p) => p.id === task.productId)
    : undefined
  const isPromotion = task.kind === 'promotion'
  const confirmed = isConfirmedPromotion(task)
  const Icon = confirmed ? Tag : CalendarCheck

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
      </div>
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
