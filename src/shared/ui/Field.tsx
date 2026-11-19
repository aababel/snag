import { useId, type InputHTMLAttributes, type ReactNode } from 'react'

const controlClass =
  'min-h-touch w-full rounded-control border border-line-strong bg-surface px-3 text-base text-ink placeholder:text-muted aria-invalid:border-wait-fg'

interface FieldShellProps {
  label: string
  hint?: string
  error?: string
  children: (ids: { id: string; describedBy: string | undefined }) => ReactNode
}

/** Label, hint, and error wired to the control with the right ARIA. */
export function FieldShell({ label, hint, error, children }: FieldShellProps) {
  const id = useId()
  const hintId = hint ? `${id}-hint` : undefined
  const errorId = error ? `${id}-error` : undefined
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-ink">
        {label}
      </label>
      {hint ? (
        <p id={hintId} className="mt-0.5 text-xs text-muted">
          {hint}
        </p>
      ) : null}
      <div className="mt-1.5">{children({ id, describedBy })}</div>
      {error ? (
        <p id={errorId} className="mt-1.5 text-sm text-wait-fg">
          {error}
        </p>
      ) : null}
    </div>
  )
}

interface TextFieldProps extends Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'id'
> {
  label: string
  hint?: string
  error?: string
}

export function TextField({ label, hint, error, ...props }: TextFieldProps) {
  return (
    <FieldShell label={label} hint={hint} error={error}>
      {({ id, describedBy }) => (
        <input
          id={id}
          aria-describedby={describedBy}
          aria-invalid={error ? true : undefined}
          className={controlClass}
          {...props}
        />
      )}
    </FieldShell>
  )
}

interface SelectFieldProps {
  label: string
  value: string
  onChange: (value: string) => void
  options: readonly { value: string; label: string }[]
  hint?: string
  error?: string
}

export function SelectField({
  label,
  value,
  onChange,
  options,
  hint,
  error,
}: SelectFieldProps) {
  return (
    <FieldShell label={label} hint={hint} error={error}>
      {({ id, describedBy }) => (
        <select
          id={id}
          aria-describedby={describedBy}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={controlClass}
        >
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      )}
    </FieldShell>
  )
}
