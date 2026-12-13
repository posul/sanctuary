// Contacts for pickers: each company followed by its people, then people on their own.
import type { Contact } from '../../shared/types'

export const contactLabel = (c: Contact) => (c.kind === 'person' && c.organisation ? `${c.name} (${c.organisation})` : c.name)

export function contactOptions(all: Contact[]): { id: number; label: string }[] {
  const byName = (a: Contact, b: Contact) => a.name.localeCompare(b.name)
  const companies = all.filter((c) => c.kind === 'company').sort(byName)
  const out: { id: number; label: string }[] = []
  for (const co of companies) {
    out.push({ id: co.id, label: co.name })
    for (const p of all.filter((x) => x.company_id === co.id).sort(byName)) out.push({ id: p.id, label: `${p.name} (${co.name})` })
  }
  for (const p of all.filter((x) => x.kind === 'person' && !companies.some((co) => co.id === x.company_id)).sort(byName)) out.push({ id: p.id, label: p.name })
  return out
}
