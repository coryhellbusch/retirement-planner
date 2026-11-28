import { useId } from 'react'

interface Props {
  name: string
  label: string
  value: string
  onChange: (value: string) => void
  error?: string
  unit?: string
  hint?: string
  whole?: boolean
}
export function NumberField({
  name,
  label,
  value,
  onChange,
  error,
  unit,
  hint,
  whole,
}: Props) {
  const id = useId()
  return (
    <div className="min-w-0">
      <label
        htmlFor={id}
        className="mb-2 block text-sm font-medium text-slate-700"
      >
        {label}
      </label>
      <div
        className={`flex items-center rounded-lg border bg-white focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-emerald-800 ${error ? 'border-red-600' : 'border-stone-300'}`}
      >
        <input
          id={id}
          name={name}
          type="text"
          inputMode={whole ? 'numeric' : 'decimal'}
          autoComplete="off"
          spellCheck={false}
          value={value === '0' ? '' : value}
          placeholder={value === '0' ? '0' : undefined}
          onChange={(event) => onChange(event.target.value)}
          aria-invalid={Boolean(error)}
          aria-describedby={
            error ? `${id}-error` : hint ? `${id}-hint` : undefined
          }
          className="min-w-0 w-full rounded-lg bg-transparent px-3 py-3 text-base tabular-nums outline-none"
        />
        {unit && (
          <span aria-hidden="true" className="pr-3 text-sm text-slate-500">
            {unit}
          </span>
        )}
      </div>
      {error ? (
        <p id={`${id}-error`} className="mt-2 text-xs leading-5 text-red-700">
          {error}
        </p>
      ) : (
        hint && (
          <p
            id={`${id}-hint`}
            className="mt-2 text-xs leading-5 text-slate-500"
          >
            {hint}
          </p>
        )
      )}
    </div>
  )
}
