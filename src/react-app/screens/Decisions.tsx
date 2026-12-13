import { useState } from 'react'
import type { Decision, DecisionStatus, DocLink } from '../../shared/types'
import { DECISION_STATUS_LABEL, DOC_KINDS } from '../../shared/types'
import { EditPanel } from '../components/Edit'
import { orNull, useForm } from '../lib/form'
import { Icon } from '../components/Icon'
import { Button, Field, PageTitle, Pill } from '../components/ui'
import { fmtDate, todayIso } from '../lib/format'
import { useApp } from '../store/app'
import { DateInput } from '../components/DateInput'
import { PhotoGrid, Photos } from '../components/Photos'

const STATUS_TONE = { draft: 'warn', proposed: 'accent', agreed: 'ok', rejected: 'muted' } as const

export function Decisions() {
  const data = useApp((s) => s.data!)
  const [editing, setEditing] = useState<Decision | 'new' | null>(null)
  const [link, setLink] = useState<DocLink | 'new' | null>(null)
  const photos = data.photos
  const [show, setShow] = useState<DecisionStatus | 'all'>('all')
  const when = (d: Decision) => d.decided_on ?? d.created_at.slice(0, 10)
  const sorted = [...data.decisions].sort((a, b) => when(b).localeCompare(when(a)) || b.id - a.id)
  const decisions = show === 'all' ? sorted : sorted.filter((d) => d.status === show)
  const filters: [DecisionStatus | 'all', string, number][] = [
    ['all', 'All', sorted.length],
    ...(Object.keys(DECISION_STATUS_LABEL) as DecisionStatus[]).map((k) => [k, DECISION_STATUS_LABEL[k], sorted.filter((d) => d.status === k).length] as [DecisionStatus, string, number]),
  ]
  return (
    <div className="space-y-6">
      <PageTitle
        title="Decisions"
        sub="What the three of you are deciding and have decided, so nobody has to remember. Agree by phone or text, then mark it Agreed here."
        actions={<Button variant="primary" onClick={() => setEditing('new')}><Icon name="plus" className="size-4" /> Add decision</Button>}
      />
      <div className="flex w-fit flex-wrap rounded-lg border border-line bg-surface p-0.5">
        {filters.map(([k, label, n]) => (
          <button key={k} onClick={() => setShow(k)} className={`rounded-md px-3 py-1.5 text-sm ${show === k ? 'bg-accent-soft font-semibold text-accent' : 'text-muted'}`}>
            {label} <span className="text-label">{n}</span>
          </button>
        ))}
      </div>
      {decisions.length ? (
        <ul className="space-y-3">
          {decisions.map((d) => {
            return (
              <li key={d.id} className="card space-y-2 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="font-semibold">{d.title}</h3>
                    <p className="text-note text-muted">
                      {d.decided_on && (d.status === 'agreed' || d.status === 'rejected') ? `${DECISION_STATUS_LABEL[d.status]} ${fmtDate(d.decided_on)}` : `Added ${fmtDate(d.created_at.slice(0, 10))}`}
                      {d.created_by === 0 ? ' · added by Claude' : ''}
                    </p>
                  </div>
                  <span className="flex items-center gap-2">
                    <Pill tone={STATUS_TONE[d.status]}>{DECISION_STATUS_LABEL[d.status]}</Pill>
                    <Button size="sm" variant="quiet" onClick={() => setEditing(d)}>Edit</Button>
                  </span>
                </div>
                {d.detail && <p className="whitespace-pre-wrap">{d.detail}</p>}
                {(() => { const ev = photos.filter((p) => p.decision_id === d.id); return ev.length ? <PhotoGrid photos={ev} size="sm" /> : null })()}
              </li>
            )
          })}
        </ul>
      ) : <p className="empty">{show === 'all' ? 'No decisions yet.' : `No ${DECISION_STATUS_LABEL[show].toLowerCase()} decisions.`}</p>}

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
  const { form, set, setForm } = useForm({ title: decision?.title ?? '', detail: decision?.detail ?? '', status: decision?.status ?? ('draft' as DecisionStatus), decided_on: decision?.decided_on ?? '' })
  const dated = form.status === 'agreed' || form.status === 'rejected'
  return (
    <EditPanel
      title={decision ? `Edit ${decision.title}` : 'Add decision'}
      path="/decisions"
      record={decision}
      valid={!!form.title.trim() && (!dated || !!form.decided_on)}
      onClose={onClose}
      body={() => ({ title: form.title.trim(), detail: orNull(form.detail), status: form.status, decided_on: dated ? form.decided_on : null })}
    >
      <Field label="Decision"><input className="field" value={form.title} onChange={(e) => set('title', e.target.value)} placeholder="Sell rather than rent" autoFocus /></Field>
      <Field label="Detail and reasons"><textarea className="field min-h-28" value={form.detail} onChange={(e) => set('detail', e.target.value)} /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Status">
          <select className="field" value={form.status} onChange={(e) => {
            const status = e.target.value as DecisionStatus
            setForm((f) => ({ ...f, status, decided_on: (status === 'agreed' || status === 'rejected') && !f.decided_on ? todayIso() : f.decided_on }))
          }}>
            {(Object.keys(DECISION_STATUS_LABEL) as DecisionStatus[]).map((k) => <option key={k} value={k}>{DECISION_STATUS_LABEL[k]}</option>)}
          </select>
        </Field>
        {dated && <Field label={form.status === 'agreed' ? 'Agreed on' : 'Rejected on'}><DateInput value={form.decided_on} onChange={(v) => set('decided_on', v)} /></Field>}
      </div>
      {decision
        ? <Photos decisionId={decision.id} title="Evidence" addLabel="Add photo or PDF" empty="No evidence yet. Add a screenshot of the text thread, an appraisal or a letter." />
        : <p className="text-note text-muted">Add evidence (a photo or PDF) after saving.</p>}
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
