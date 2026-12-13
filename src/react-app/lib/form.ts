// Form state for the simple editors, and the small converters their fields need.
import { useState } from 'react'

export function useForm<T extends object>(initial: T) {
  const [form, setForm] = useState<T>(initial)
  const set = <K extends keyof T>(k: K, v: T[K]) => setForm((f) => ({ ...f, [k]: v }))
  return { form, set, setForm }
}

/** Empty string → null, for optional text fields. */
export const orNull = (s: string) => (s.trim() ? s.trim() : null)
/** Select value ↔ id or null. */
export const idOrNull = (s: string) => (s ? Number(s) : null)
