import { useEffect, useRef, useState } from 'react'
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
  const triggerRef = useRef<HTMLButtonElement>(null)
  const keepRef = useRef<HTMLButtonElement>(null)
  const wasAsking = useRef(false)

  // Keyboard users must not lose their place when the controls swap: move to
  // the safe choice, and come back to the trigger afterwards.
  useEffect(() => {
    if (asking) keepRef.current?.focus()
    else if (wasAsking.current) triggerRef.current?.focus()
    wasAsking.current = asking
  }, [asking])

  if (!asking) {
    return (
      <Button ref={triggerRef} variant="danger" onClick={() => setAsking(true)}>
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
      <Button
        ref={keepRef}
        variant="secondary"
        onClick={() => setAsking(false)}
      >
        Keep it
      </Button>
    </div>
  )
}
