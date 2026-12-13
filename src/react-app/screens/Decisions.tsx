import { useState } from 'react'
import type { Decision, DocLink } from '../../shared/types'
import { DOC_KINDS } from '../../shared/types'
import { EditPanel } from '../components/Edit'
import { orNull, useForm } from '../lib/form'
import { Icon } from '../components/Icon'
import { Avatar, Button, Field, PageTitle, Pill } from '../components/ui'
import { api } from '../lib/api'
import { fmtDate } from '../lib/format'
import { save, useApp } from '../store/app'
import { DateInput } from '../components/DateInput'

export function Decisions() {
  const data = useApp((s) => s.data!)
  const [editing, setEditing] = useState<Decision | 'new' | null>(null)
  const [link, setLink] = useState<DocLink | 'new' | null>(null)
  const people = data.people.filter((p) => p.active)
  const decisions = [...data.decisions].sort((a, b) => (b.decided_on ?? b.created_at).localeCompare(a.decided_on ?? a.created_at))
  const agree = (d: Decision, yes: boolean) => save(() => api.post(`/decisions/${d.id}/agree`, { agree: yes }))
  return (
    <div className="space-y-6">
      <PageTitle
        title="Decisions"
        sub="What the three of you have agreed, so nobody has to remember. Tick when you agree."
        actions={<Button variant="primary" onClick={() => setEditing('new')}><Icon name="plus" className="size-4" /> Add decision</Button>}
      />
      {decisions.length ? (
        <ul className="space-y-3">
          {decisions.map((d) => {
            const mine = d.agreed_by.includes(data.me.id)
            const all = people.every((p) => d.agreed_by.includes(p.id))
            return (
              <li key={d.id} className="card space-y-2 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="font-semibold">{d.title}</h3>
                    <p className="text-note text-muted">{d.decided_on ? `Decided ${fmtDate(d.decided_on)}` : 'Proposed'}{d.created_by === 0 ? ' · proposed by Claude' : ''}</p>
                  </div>
                  <span className="flex items-center gap-2">
                    {all ? <Pill tone="ok">Everyone agrees</Pill> : <Pill tone="warn">{d.agreed_by.length} of {people.length} agree</Pill>}
                    <Button size="sm" variant="quiet" onClick={() => setEditing(d)}>Edit</Button>
                  </span>
                </div>
                {d.detail && <p className="whitespace-pre-wrap">{d.detail}</p>}
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <span className="flex gap-1">{d.agreed_by.map((id) => <Avatar key={id} person={data.people.find((p) => p.id === id)} />)}</span>
                  <Button size="sm" variant={mine ? 'plain' : 'primary'} onClick={() => void agree(d, !mine)}>
                    {mine ? 'Take back my agreement' : <><Icon name="check" className="size-4" /> I agree</>}
                  </Button>
                </div>
              </li>
            )
          })}
        </ul>
      ) : <p className="empty">No decisions yet.</p>}

      <section className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-xl font-semibold">Documents</h2>
            <p className="text-sm text-muted">Links only. The documents stay in your private shared folders (iCloud), never in Sanctuary.</p>
          </div>
          <Button onClick={() => setLink('new')}><Icon name="link" className="size-4" /> Add link</Button>
        </div>
        {data.links.length ? (
          <ul className="card divide-y divide-line">
            {data.links.map((l) => (
              <li key={l.id} className="flex flex-wrap items-center gap-3 px-3 py-2.5">
                <Icon name="file" className="size-5 text-muted" />
                <a className="link min-w-0 flex-1 font-semibold" href={l.url} target="_blank" rel="noopener noreferrer">{l.title}</a>
                <Pill>{l.kind}</Pill>
                {l.notes && <span className="basis-full pl-8 text-note text-muted">{l.notes}</span>}
                <Button size="sm" variant="quiet" onClick={() => setLink(l)}>Edit</Button>
              </li>
            ))}
          </ul>
        ) : <p className="empty">No document links yet.</p>}
      </section>

      {editing && <DecisionEditor decision={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
      {link && <LinkEditor link={link === 'new' ? null : link} onClose={() => setLink(null)} />}
    </div>
  )
}

function DecisionEditor({ decision, onClose }: { decision: Decision | null; onClose: () => void }) {
  const { form, set } = useForm({ title: decision?.title ?? '', detail: decision?.detail ?? '', decided_on: decision?.decided_on ?? '' })
  return (
    <EditPanel
      title={decision ? `Edit ${decision.title}` : 'Add decision'}
      path="/decisions"
      record={decision}
      valid={!!form.title.trim()}
      onClose={onClose}
      body={() => ({ title: form.title.trim(), detail: orNull(form.detail), decided_on: form.decided_on || null })}
    >
      <Field label="Decision"><input className="field" value={form.title} onChange={(e) => set('title', e.target.value)} placeholder="Sell rather than rent" autoFocus /></Field>
      <Field label="Detail and reasons"><textarea className="field min-h-28" value={form.detail} onChange={(e) => set('detail', e.target.value)} /></Field>
      <Field label="Decided on (leave empty while it is a proposal)"><DateInput value={form.decided_on} onChange={(v) => set('decided_on', v)} /></Field>
    </EditPanel>
  )
}

function LinkEditor({ link, onClose }: { link: DocLink | null; onClose: () => void }) {
  const { form, set } = useForm({ title: link?.title ?? '', kind: link?.kind ?? 'Property', url: link?.url ?? '', notes: link?.notes ?? '' })
  const urlOk = /^https:\/\/\S+$/.test(form.url.trim())
  return (
    <EditPanel
      title={link ? `Edit ${link.title}` : 'Add document link'}
      path="/links"
      record={link}
      valid={!!form.title.trim() && urlOk}
      onClose={onClose}
      deleteLabel="Remove link"
      body={() => ({ title: form.title.trim(), kind: form.kind, url: form.url.trim(), notes: orNull(form.notes) })}
    >
      <Field label="Name"><input className="field" value={form.title} onChange={(e) => set('title', e.target.value)} placeholder="Building and contents insurance" autoFocus /></Field>
      <Field label="Kind"><select className="field" value={form.kind} onChange={(e) => set('kind', e.target.value)}>{DOC_KINDS.map((k) => <option key={k}>{k}</option>)}</select></Field>
      <Field label="Link to the shared folder or file"><input className="field" value={form.url} onChange={(e) => set('url', e.target.value)} placeholder="https://www.icloud.com/…" /></Field>
      {form.url.trim() && !urlOk && <p className="text-sm text-danger">Paste a link that starts with https://</p>}
      <Field label="Notes"><textarea className="field min-h-20" value={form.notes} onChange={(e) => set('notes', e.target.value)} /></Field>
      <p className="text-note text-muted">Only people you have shared the folder with can open it. Sanctuary keeps the link, not the document.</p>
    </EditPanel>
  )
}
