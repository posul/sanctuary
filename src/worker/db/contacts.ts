// Companies and their people (migration 0013). A company never belongs to another company; a person's
// company_id must name a company. `organisation` is kept as a copy of the company's name for search.
type Row = { id: number; name: string; kind: 'company' | 'person'; company_id: number | null }

/** Checks and completes a contact write in place. Returns an error message, or null. */
export async function contactRules(db: D1Database, data: Record<string, unknown>, id: number | null): Promise<string | null> {
  const current = id == null ? null : await db.prepare('SELECT id, name, kind, company_id FROM contacts WHERE id = ?').bind(id).first<Row>()
  const kind = (data.kind as Row['kind'] | undefined) ?? current?.kind ?? 'person'
  const name = (data.name as string | undefined) ?? current?.name
  if (kind === 'company') {
    data.company_id = null
    data.organisation = name ?? null
    return null
  }
  if (current?.kind === 'company') {
    const people = await db.prepare('SELECT count(*) AS n FROM contacts WHERE company_id = ?').bind(current.id).first<{ n: number }>()
    if (people && people.n > 0) return 'This company has people. Move them to another company or remove them first.'
  }
  if (!('company_id' in data)) return null
  if (data.company_id == null) {
    data.organisation = null
    return null
  }
  const company = await db.prepare('SELECT id, name, kind FROM contacts WHERE id = ?').bind(data.company_id).first<Row>()
  if (!company || company.kind !== 'company') return 'Pick a company from Contacts.'
  data.organisation = company.name
  return null
}

/** Before a company is deleted: its people stay, as people on their own. */
export const releasePeople = (db: D1Database, id: number) =>
  db.prepare('UPDATE contacts SET organisation = NULL, company_id = NULL WHERE company_id = ?').bind(id).run()

/** After a company is saved: its people's copy of the name follows. */
export const syncCompanyName = (db: D1Database, id: number) =>
  db.prepare("UPDATE contacts SET organisation = (SELECT name FROM contacts c WHERE c.id = ?) WHERE company_id = ? AND kind = 'person'").bind(id, id).run()
