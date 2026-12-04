import { useId, useState } from 'react'
import type { Task } from '../../domain'
import { Button } from '../../shared/ui/Button'
import { RECENT_DONE_DAYS, splitDone } from './calendar'
import { TaskList, type OnRescheduled } from './TaskList'

/**
 * Completed tasks, newest first. Only recent ones are listed until asked, so
 * months of history do not bury the rest of the page.
 */
export function DoneSection({
  tasks,
  today,
  onRescheduled,
}: {
  /** Completed tasks, newest first. */
  tasks: readonly Task[]
  today: string
  onRescheduled: OnRescheduled
}) {
  const [showOlder, setShowOlder] = useState(false)
  const headingId = useId()
  const listId = useId()
  const { recent, older } = splitDone(tasks, today)
  const shown = showOlder ? [...recent, ...older] : recent

  return (
    <section aria-labelledby={headingId} className="mb-8 max-w-prose">
      <h2 id={headingId} className="mb-3 font-serif text-xl text-ink">
        Done
      </h2>
      <div id={listId}>
        {shown.length > 0 ? (
          <TaskList tasks={shown} showDate onRescheduled={onRescheduled} />
        ) : (
          <p className="text-muted">
            {older.length > 0
              ? `Nothing completed in the last ${RECENT_DONE_DAYS} days.`
              : 'Nothing completed yet. Tasks you check off will show up here.'}
          </p>
        )}
      </div>
      {older.length > 0 ? (
        <Button
          variant="secondary"
          className="mt-3"
          aria-expanded={showOlder}
          aria-controls={listId}
          onClick={() => setShowOlder((open) => !open)}
        >
          {showOlder ? 'Hide older' : `Show older (${older.length})`}
        </Button>
      ) : null}
    </section>
  )
}
