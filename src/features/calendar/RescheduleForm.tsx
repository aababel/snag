import { useState, type FormEvent, type KeyboardEvent } from 'react'
import { useData } from '../../data/DataProvider'
import { rescheduleTask } from '../../data/mutations'
import type { Task } from '../../domain'
import { Button } from '../../shared/ui/Button'
import { TextField } from '../../shared/ui/Field'

/** Inline editor for a task's date, shown inside its row. */
export function RescheduleForm({
  task,
  onSaved,
  onCancel,
}: {
  task: Task
  onSaved: (dueOn: string | null) => void
  onCancel: () => void
}) {
  const { commit } = useData()
  // A promotion's date is the retailer's claim, so it is typed fresh each time.
  // Nothing else is ever offered a date it does not already have.
  const [value, setValue] = useState(
    task.kind === 'promotion' ? '' : (task.dueOn ?? ''),
  )
  const [error, setError] = useState<string | undefined>()

  async function save(dueOn: string | null) {
    const result = await commit(rescheduleTask(task.id, dueOn))
    if (!result.ok) {
      setError(result.error)
      return
    }
    onSaved(dueOn)
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    // A half-typed date also reads as empty, so saving it must not clear.
    if (value === '') {
      setError(
        task.dueOn === null
          ? 'Pick a date.'
          : 'Pick a date, or use Clear date.',
      )
      return
    }
    void save(value)
  }

  function handleKeyDown(event: KeyboardEvent) {
    if (event.key !== 'Escape') return
    event.preventDefault()
    onCancel()
  }

  return (
    <form
      onSubmit={handleSubmit}
      onKeyDown={handleKeyDown}
      noValidate
      aria-label={`Change date: ${task.title}`}
      className="mt-3 grid gap-3 border-t border-line pt-3"
    >
      <TextField
        label="New date"
        type="date"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        error={error}
        // Opened by a button the user just pressed; put them in the field.
        autoFocus
      />
      <div className="flex flex-wrap gap-2">
        <Button type="submit">Save date</Button>
        {task.dueOn === null ? null : (
          <Button variant="secondary" onClick={() => void save(null)}>
            Clear date
          </Button>
        )}
        <Button variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  )
}
