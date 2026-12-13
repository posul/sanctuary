// Contacts are companies with their people, plus people on their own (migration 0013, Paul 13 Dec 2026).
// A company card holds its shared phone, email and website and lists its people; tasks and costs can
// link to the company or to a person.
import { useState } from 'react'
import type { Contact } from '../../shared/types'
import { CONTACT_ROLES } from '../../shared/types'
import { EditPanel } from '../components/Edit'
import { idOrNull, orNull, useForm } from '../lib/form'
import { Icon } from '../components/Icon'
import { Avatar, Button, Field, PageTitle, Pill } from '../components/ui'
import { useApp } from '../store/app'

type Editing = { contact: Contact | null; defaults?: Partial<Contact> }

export function Contacts() {
  const data = useApp((s) => s.data!)
  const [editing, setEditing] = useState<Editing | null>(null)
  const [q, setQ] = useState('')
  const hit = (c: Contact) => !q || [c.name, c.organisation, c.role, c.notes].some((v) => v?.toLowerCase().includes(q.toLowerCase()))
  const byName = (a: Contact, b: Contact) => a.name.localeCompare(b.name)
  const companies = data.contacts.filter((c) => c.kind === 'company')
  const peopleOf = (id: number) => data.contacts.filter((p) => p.kind === 'person' && p.company_id === id).sort(byName)
  // A company shows when it or any of its people match; a person on their own when they match.
  const shown = [
    ...companies.filter((c) => hit(c) || peopleOf(c.id).some(hit)),
    ...data.contacts.filter((p) => p.kind === 'person' && (p.company_id == null || !companies.some((c) => c.id === p.company_id)) && hit(p)),
  ].sort(byName)
  const roles = [...CONTACT_ROLES, null]
  return (
    <div className="space-y-5">
      <PageTitle
        title="Contacts"
        sub="Companies with their people, and people on their own: agents, tradies, charities, council and neighbours."
        actions={
          <span className="flex flex-wrap gap-2">
            <Button onClick={() => setEditing({ contact: null, defaults: { kind: 'company' } })}><Icon name="plus" className="size-4" /> Add company</Button>
            <Button variant="primary" onClick={() => setEditing({ contact: null, defaults: { kind: 'person' } })}><Icon name="plus" className="size-4" /> Add person</Button>
          </span>
        }
      />
      <input className="field max-w-sm" placeholder="Search contacts" value={q} onChange={(e) => setQ(e.target.value)} />
      {!shown.length && <p className="empty">{q ? 'No contacts match.' : 'No contacts yet.'}</p>}
      {roles.map((role) => {
        const group = shown.filter((c) => (c.role ?? null) === role)
        if (!group.length) return null
        return (
          <section key={role ?? 'none'} className="space-y-2">
            <h2 className="section-label">{role ?? 'No role'}</h2>
            <div className="grid items-start gap-3 desk:grid-cols-2">
              {group.map((c) => (
                <ContactCard
                  key={c.id}
                  contact={c}
                  people={c.kind === 'company' ? peopleOf(c.id) : []}
                  onEdit={(x) => setEditing({ contact: x })}
                  onAddPerson={() => setEditing({ contact: null, defaults: { kind: 'person', company_id: c.id, role: c.role } })}
                />
              ))}
            </div>
          </section>
        )
      })}
      {editing && <ContactEditor contact={editing.contact} defaults={editing.defaults} onClose={() => setEditing(null)} />}
    </div>
  )
}

function Reach({ c }: { c: Contact }) {
  if (!c.phone && !c.email && !c.website) return null
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
      {c.phone && <a className="link" href={`tel:${c.phone.replace(/[^\d+]/g, '')}`}>{c.phone}</a>}
      {c.email && <a className="link" href={`mailto:${c.email}`}>{c.email}</a>}
      {c.website && <a className="link" href={c.website} target="_blank" rel="noopener noreferrer">Website</a>}
    </div>
  )
}

function ContactCard({ contact: c, people, onEdit, onAddPerson }: { contact: Contact; people: Contact[]; onEdit: (c: Contact) => void; onAddPerson: () => void }) {
  const data = useApp((s) => s.data!)
  const owner = data.people.find((p) => p.id === c.owner_id)
  const ids = [c.id, ...people.map((p) => p.id)]
  const tasks = data.tasks.filter((t) => t.contacts.some((id) => ids.includes(id)) && t.state === 'active' && t.status !== 'done')
  const company = c.kind === 'company'
  return (
    <div className="card space-y-1.5 p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <Icon name={company ? 'company' : 'contacts'} className="size-4 shrink-0 text-muted" />
          <h3 className="font-semibold">{c.name}</h3>
        </div>
        <Button size="sm" variant="quiet" onClick={() => onEdit(c)}>Edit</Button>
      </div>
      <Reach c={c} />
      {c.notes && <p className="line-clamp-3 text-sm whitespace-pre-wrap text-muted">{c.notes}</p>}
      {company && (
        <div className="mt-2 rounded-lg border border-line">
          {people.length > 0 && (
            <ul className="divide-y divide-line">
              {people.map((p) => (
                <li key={p.id} className="flex items-start gap-2 px-3 py-2">
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <p className="text-sm font-semibold">{p.name}</p>
                    <Reach c={p} />
                    {p.notes && <p className="line-clamp-2 text-note whitespace-pre-wrap text-muted">{p.notes}</p>}
                  </div>
                  <Button size="sm" variant="quiet" onClick={() => onEdit(p)}>Edit</Button>
                </li>
              ))}
            </ul>
          )}
          <button className={`flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-muted hover:bg-accent-soft hover:text-ink ${people.length ? 'border-t border-line' : ''}`} onClick={onAddPerson}>
            <Icon name="plus" className="size-4" /> Add a person at {c.name}
          </button>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2 pt-1">
        {owner && <span className="inline-flex items-center gap-1 text-note text-muted"><Avatar person={owner} /> {owner.name} deals with them</span>}
        {tasks.length > 0 && <Pill>{tasks.length} open task{tasks.length === 1 ? '' : 's'}</Pill>}
      </div>
    </div>
  )
}

function ContactEditor({ contact, defaults = {}, onClose }: { contact: Contact | null; defaults?: Partial<Contact>; onClose: () => void }) {
  const data = useApp((s) => s.data!)
  const init = { ...defaults, ...(contact ?? {}) }
  const { form, set } = useForm({
    kind: (init.kind ?? 'person') as Contact['kind'], company_id: String(init.company_id ?? ''),
    name: init.name ?? '', role: init.role ?? '', phone: init.phone ?? '',
    email: init.email ?? '', website: init.website ?? '', notes: init.notes ?? '', owner_id: String(init.owner_id ?? ''),
  })
  const companies = data.contacts.filter((c) => c.kind === 'company' && c.id !== contact?.id).sort((a, b) => a.name.localeCompare(b.name))
  const hasPeople = !!contact && data.contacts.some((p) => p.company_id === contact.id)
  const company = form.kind === 'company'
  const urlOk = !form.website.trim() || /^https?:\/\/\S+$/.test(form.website.trim())
  const label = company ? 'company' : 'person'
  return (
    <EditPanel
      title={contact ? `Edit ${contact.name}` : `Add ${label}`}
      path="/contacts"
      record={contact}
      valid={!!form.name.trim() && urlOk}
      onClose={onClose}
      body={() => ({
        kind: form.kind, company_id: company ? null : idOrNull(form.company_id),
        name: form.name.trim(), role: form.role || null, phone: orNull(form.phone),
        email: orNull(form.email), website: orNull(form.website), notes: orNull(form.notes), owner_id: idOrNull(form.owner_id),
      })}
    >
      {!hasPeople && (
        <div className="flex w-fit rounded-lg border border-line bg-surface p-0.5">
          {(['company', 'person'] as const).map((k) => (
            <button key={k} type="button" onClick={() => set('kind', k)} className={`rounded-md px-3 py-1.5 text-sm ${form.kind === k ? 'bg-accent-soft font-semibold text-accent' : 'text-muted'}`}>
              {k === 'company' ? 'Company' : 'Person'}
            </button>
          ))}
        </div>
      )}
      <Field label={company ? 'Company name' : 'Name'}><input className="field" value={form.name} onChange={(e) => set('name', e.target.value)} autoFocus /></Field>
      <div className="grid grid-cols-2 gap-3">
        {!company && (
          <Field label="Company">
            <select className="field" value={form.company_id} onChange={(e) => set('company_id', e.target.value)}>
              <option value="">None (on their own)</option>
              {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
        )}
        <Field label="Role">
          <select className="field" value={form.role} onChange={(e) => set('role', e.target.value)}>
            <option value="">None</option>
            {CONTACT_ROLES.map((r) => <option key={r}>{r}</option>)}
          </select>
        </Field>
        <Field label={company ? 'Main phone' : 'Phone'}><input className="field" type="tel" value={form.phone} onChange={(e) => set('phone', e.target.value)} /></Field>
        <Field label="Email"><input className="field" type="email" value={form.email} onChange={(e) => set('email', e.target.value)} /></Field>
      </div>
      {(company || form.website) && <Field label="Website"><input className="field" value={form.website} onChange={(e) => set('website', e.target.value)} placeholder="https://" /></Field>}
      {!urlOk && <p className="text-sm text-danger">A website starts with https://</p>}
      <Field label="Who deals with them">
        <select className="field" value={form.owner_id} onChange={(e) => set('owner_id', e.target.value)}>
          <option value="">Anyone</option>
          {data.people.filter((p) => p.active).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </Field>
      <Field label="Notes"><textarea className="field min-h-24" value={form.notes} onChange={(e) => set('notes', e.target.value)} /></Field>
      {hasPeople && <p className="text-note text-muted">Deleting the company keeps its people, as people on their own.</p>}
    </EditPanel>
  )
}
