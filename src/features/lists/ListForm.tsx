import { useState, type FormEvent } from 'react'
import { Button } from '../../shared/ui/Button'
import { TextField } from '../../shared/ui/Field'

export function ListForm({
  initialName = '',
  initialOccasion = '',
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initialName?: string
  initialOccasion?: string
  submitLabel: string
  /** Resolves to an error message to show, or `null` on success. */
  onSubmit: (input: {
    name: string
    occasion: string
  }) => Promise<string | null>
  onCancel: () => void
}) {
  const [name, setName] = useState(initialName)
  const [occasion, setOccasion] = useState(initialOccasion)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (name.trim() === '') {
      setError('Give this list a name.')
      return
    }
    setError(await onSubmit({ name: name.trim(), occasion: occasion.trim() }))
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="mb-8 grid max-w-prose gap-4 rounded-card border border-line bg-surface p-5"
    >
      <TextField
        label="List name"
        value={name}
        onChange={(e) => setName(e.target.value)}
        error={error ?? undefined}
        autoComplete="off"
      />
      <TextField
        label="Occasion"
        hint="Optional, for example Birthday or Anniversary"
        value={occasion}
        onChange={(e) => setOccasion(e.target.value)}
      />
      <div className="flex flex-wrap gap-3">
        <Button type="submit">{submitLabel}</Button>
        <Button variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  )
}
