// Plain ISO dates (YYYY-MM-DD) as whole days, so schedule maths never meets time zones.
const DAY = 86_400_000

export const isIsoDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s))
export const toDay = (iso: string): number => Math.round(Date.parse(`${iso}T00:00:00Z`) / DAY)
export const fromDay = (day: number): string => new Date(day * DAY).toISOString().slice(0, 10)
export const addDays = (iso: string, n: number): string => fromDay(toDay(iso) + n)

/** The To date after a From changes: kept if it is still on or after the From, else From plus `days - 1`. */
export const followOn = (from: string, to: string | null | undefined, days = 1): string =>
  from && (!to || to < from) ? addDays(from, Math.max(1, days) - 1) : (to ?? '')
