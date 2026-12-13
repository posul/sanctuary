// Every date field in the app. `after` is the date this one follows (the From for a To): while this
// field is empty, focusing it starts it at that date, so the picker opens on the right month.
// Screens also move the To along when a From is set past it (`followOn` in shared/dates.ts).

export function DateInput({ value, onChange, after, className = 'field', ...rest }: {
  value: string | null | undefined
  onChange: (v: string) => void
  after?: string | null
  className?: string
  'aria-label'?: string
}) {
  const start = () => { if (!value && after) onChange(after) }
  return <input type="date" className={className} value={value ?? ''} onPointerDown={start} onFocus={start} onChange={(e) => onChange(e.target.value)} {...rest} />
}

