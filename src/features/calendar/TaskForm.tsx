import { useState, type FormEvent } from 'react'
import { useData } from '../../data/DataProvider'
import { addTask } from '../../data/mutations'
import { TASK_KINDS, type TaskKind } from '../../domain'
import { Button } from '../../shared/ui/Button'
import { SelectField, TextField } from '../../shared/ui/Field'
import { isSourceNoteEnough } from './calendar'
import { TASK_KIND_LABELS } from './TaskList'

export function TaskForm({
  defaultDate,
  onDone,
}: {
  defaultDate: string
  onDone: () => void
}) {
  const { data, commit } = useData()
  const [title, setTitle] = useState('')
  const [kind, setKind] = useState<TaskKind>('price-check')
  const [initialDate] = useState(defaultDate)
  // Null until the user edits the date. A promotion's date is never pre-filled:
  // only the retailer can announce it. A date the user typed survives a change
  // of type.
  const [typedDate, setTypedDate] = useState<string | null>(null)
  const dueOn = typedDate ?? (kind === 'promotion' ? '' : initialDate)
  const [productId, setProductId] = useState('')
  const [sourceNote, setSourceNote] = useState('')
  const [errors, setErrors] = useState<{ title?: string; source?: string }>({})
  const [formError, setFormError] = useState<string | null>(null)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const next: typeof errors = {}
    if (title.trim() === '') next.title = 'Say what you want to do.'
    if (kind === 'promotion' && sourceNote.trim() === '') {
      next.source = 'Say where the retailer announced it.'
    } else if (kind === 'promotion' && !isSourceNoteEnough(sourceNote)) {
      next.source =
        'Add a link, or say who announced it (at least two words, like "Retailer email").'
    }
    setErrors(next)
    if (Object.keys(next).length > 0) return
    const result = await commit(
      addTask({
        title: title.trim(),
        kind,
        dueOn: dueOn === '' ? null : dueOn,
        productId: productId === '' ? null : productId,
        sourceNote: kind === 'promotion' ? sourceNote.trim() : null,
      }),
    )
    if (!result.ok) {
      setFormError(result.error)
      return
    }
    onDone()
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="mb-6 grid max-w-prose gap-4 rounded-card border border-line bg-surface p-5"
    >
      <TextField
        label="What to do"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        error={errors.title}
        autoComplete="off"
        // Opened by a button the user just pressed; put them in the form.
        autoFocus
      />
      <SelectField
        label="Type"
        value={kind}
        onChange={(v) => setKind(v as TaskKind)}
        options={TASK_KINDS.map((k) => ({
          value: k,
          label:
            k === 'promotion'
              ? 'Retailer promotion (confirmed)'
              : `My check: ${TASK_KIND_LABELS[k].toLowerCase()}`,
        }))}
      />
      {kind === 'promotion' ? (
        <TextField
          label="Where did the retailer announce it?"
          hint="Only add a promotion the retailer has confirmed. Guessed sale dates belong in your own checks."
          value={sourceNote}
          onChange={(e) => setSourceNote(e.target.value)}
          error={errors.source}
        />
      ) : null}
      <TextField
        label="Date"
        type="date"
        value={dueOn}
        onChange={(e) => setTypedDate(e.target.value)}
      />
      <SelectField
        label="Item"
        value={productId}
        onChange={setProductId}
        options={[
          { value: '', label: 'Not tied to an item' },
          ...data.products
            .filter((p) => p.status === 'wanted')
            .map((p) => ({ value: p.id, label: p.name })),
        ]}
      />
      {formError ? (
        <p role="alert" className="text-sm text-wait-fg">
          {formError}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-3">
        <Button type="submit">Add task</Button>
        <Button variant="secondary" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  )
}
