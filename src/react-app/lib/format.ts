// Dates and money, always en-AU.
const d = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00`)

export const fmtDay = (iso: string | null | undefined) =>
  iso ? d(iso).toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short' }) : ''
export const fmtDate = (iso: string | null | undefined) =>
  iso ? d(iso).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' }) : ''
export const fmtShort = (iso: string | null | undefined) => (iso ? d(iso).toLocaleDateString('en-AU', { day: 'numeric', month: 'short' }) : '')
export const fmtStamp = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleString('en-AU', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : ''
export const money = (cents: number) =>
  (cents / 100).toLocaleString('en-AU', { style: 'currency', currency: 'AUD', minimumFractionDigits: cents % 100 ? 2 : 0 })
export { todayIso } from '../../shared/today'
