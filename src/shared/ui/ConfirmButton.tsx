import { useState } from 'react'
import { Button } from './Button'

/** Two-step button for destructive actions: ask, then do. */
export function ConfirmButton({
  label,
  question,
  confirmLabel,
  onConfirm,
}: {
  label: string
  question: string
  confirmLabel: string
  onConfirm: () => void
}) {
  const [asking, setAsking] = useState(false)
  if (!asking) {
    return (
      <Button variant="danger" onClick={() => setAsking(true)}>
        {label}
      </Button>
    )
  }
  return (
    <div
      role="group"
      aria-label={question}
      className="flex flex-wrap items-center gap-3"
    >
      <p className="text-sm text-ink">{question}</p>
      <Button
        variant="danger"
        onClick={() => {
          setAsking(false)
          onConfirm()
        }}
      >
        {confirmLabel}
      </Button>
      <Button variant="secondary" onClick={() => setAsking(false)}>
        Keep it
      </Button>
    </div>
  )
}
