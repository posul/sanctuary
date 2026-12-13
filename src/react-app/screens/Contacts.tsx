import { useState } from 'react'
import type { Contact } from '../../shared/types'
import { CONTACT_ROLES } from '../../shared/types'
import { EditPanel } from '../components/Edit'
import { idOrNull, orNull, useForm } from '../lib/form'
import { Icon } from '../components/Icon'
import { Avatar, Button, Field, PageTitle, Pill } from '../components/ui'
import { useApp } from '../store/app'

export function Contacts() {
  const data = useApp((s) => s.data!)
  const [editing, setEditing] = useState<Contact | 'new' | null>(null)
  const [q, setQ] = useState('')
  const match = (c: Contact) => !q || [c.name, c.organisation, c.role, c.notes].some((v) => v?.toLowerCase().includes(q.toLowerCase()))
  const list = data.contacts.filter(match).sort((a, b) => a.name.localeCompare(b.name))
  const roles = [...CONTACT_ROLES, null]
  return (
    <div className="space-y-5">
      <PageTitle
        title="Contacts"
        sub="Agents, tradies, charities, council and neighbours."
        actions={<Button variant="primary" onClick={() => setEditing('new')}><Icon name="plus" className="size-4" /> Add contact</Button>}
      />
      <input className="field max-w-sm" placeholder="Search contacts" value={q} onChange={(e) => setQ(e.target.value)} />
      {!list.length && <p className="empty">{q ? 'No contacts match.' : 'No contacts yet.'}</p>}
      {roles.map((role) => {
        const group = list.filter((c) => (c.role ?? null) === role)
        if (!group.length) return null
        return (
          <section key={role ?? 'none'} className="space-y-2">
            <h2 className="section-label">{role ?? 'No role'}</h2>
            <div className="grid gap-3 desk:grid-cols-2">
              {group.map((c) => <ContactCard key={c.id} contact={c} onEdit={() => setEditing(c)} />)}
            </div>
          </section>
        )
      })}
      {editing && <ContactEditor contact={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  )
}

function ContactCard({ contact: c, onEdit }: { contact: Contact; onEdit: () => void }) {
  const data = useApp((s) => s.data!)
  const owner = data.people.find((p) => p.id === c.owner_id)
  const tasks = data.tasks.filter((t) => t.contacts.includes(c.id) && t.state === 'active' && t.status !== 'done')
  return (
    <div className="card space-y-1.5 p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="font-semibold">{c.name}</h3>
          {c.organisation && <p className="text-sm text-muted">{c.organisation}</p>}
        </div>
        <Button size="sm" variant="quiet" onClick={onEdit}>Edit</Button>
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {c.phone && <a className="link" href={`tel:${c.phone.replace(/\s/g, '')}`}>{c.phone}</a>}
        {c.email && <a className="link" href={`mailto:${c.email}`}>{c.email}</a>}
        {c.website && <a className="link" href={c.website} target="_blank" rel="noopener noreferrer">Website</a>}
      </div>
      {c.notes && <p className="line-clamp-3 text-sm whitespace-pre-wrap text-muted">{c.notes}</p>}
      <div className="flex flex-wrap items-center gap-2 pt-1">
        {owner && <span className="inline-flex items-center gap-1 text-note text-muted"><Avatar person={owner} /> {owner.name} deals with them</span>}
        {tasks.length > 0 && <Pill>{tasks.length} open task{tasks.length === 1 ? '' : 's'}</Pill>}
      </div>
    </div>
  )
}

function ContactEditor({ contact, onClose }: { contact: Contact | null; onClose: () => void }) {
  const data = useApp((s) => s.data!)
  const { form, set } = useForm({
    name: contact?.name ?? '', organisation: contact?.organisation ?? '', role: contact?.role ?? '', phone: contact?.phone ?? '',
    email: contact?.email ?? '', website: contact?.website ?? '', notes: contact?.notes ?? '', owner_id: String(contact?.owner_id ?? ''),
  })
  const urlOk = !form.website.trim() || /^https?:\/\/\S+$/.test(form.website.trim())
  return (
    <EditPanel
      title={contact ? `Edit ${contact.name}` : 'Add contact'}
      path="/contacts"
      record={contact}
      valid={!!form.name.trim() && urlOk}
      onClose={onClose}
      body={() => ({
        name: form.name.trim(), organisation: orNull(form.organisation), role: form.role || null, phone: orNull(form.phone),
        email: orNull(form.email), website: orNull(form.website), notes: orNull(form.notes), owner_id: idOrNull(form.owner_id),
      })}
    >
      <Field label="Name"><input className="field" value={form.name} onChange={(e) => set('name', e.target.value)} autoFocus /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Organisation"><input className="field" value={form.organisation} onChange={(e) => set('organisation', e.target.value)} /></Field>
        <Field label="Role">
          <select className="field" value={form.role} onChange={(e) => set('role', e.target.value)}>
            <option value="">None</option>
            {CONTACT_ROLES.map((r) => <option key={r}>{r}</option>)}
          </select>
        </Field>
        <Field label="Phone"><input className="field" type="tel" value={form.phone} onChange={(e) => set('phone', e.target.value)} /></Field>
        <Field label="Email"><input className="field" type="email" value={form.email} onChange={(e) => set('email', e.target.value)} /></Field>
      </div>
      <Field label="Website"><input className="field" value={form.website} onChange={(e) => set('website', e.target.value)} placeholder="https://" /></Field>
      {!urlOk && <p className="text-sm text-danger">A website starts with https://</p>}
      <Field label="Who deals with them">
        <select className="field" value={form.owner_id} onChange={(e) => set('owner_id', e.target.value)}>
          <option value="">Anyone</option>
          {data.people.filter((p) => p.active).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </Field>
      <Field label="Notes"><textarea className="field min-h-24" value={form.notes} onChange={(e) => set('notes', e.target.value)} /></Field>
    </EditPanel>
  )
}
