import { useState } from 'react'
import type { Area, AreaStatus } from '../../shared/types'
import { AREA_STATUS_LABEL } from '../../shared/types'
import { EditPanel } from '../components/Edit'
import { orNull, useForm } from '../lib/form'
import { Icon } from '../components/Icon'
import { photoUrl } from '../lib/api'
import { Photos } from '../components/Photos'
import { TaskList } from '../components/TaskRow'
import { ItemsOverview, RoomItems } from '../components/Items'
import { Button, Field, PageTitle, Pill } from '../components/ui'
import { api } from '../lib/api'
import { save, useApp } from '../store/app'

const STATUSES = Object.keys(AREA_STATUS_LABEL) as AreaStatus[]
const tone = (s: AreaStatus) => (s === 'cleaned' ? 'ok' : s === 'cleared' ? 'accent' : s === 'sorted' ? 'warn' : 'muted')

export function House() {
  const { data, pageArg, go } = useApp()
  const [adding, setAdding] = useState(false)
  const area = data!.areas.find((a) => a.id === pageArg)
  if (area) return <AreaDetail area={area} />
  const areas = [...data!.areas].sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name))
  const group = (kind: Area['kind']) => areas.filter((a) => a.kind === kind)
  return (
    <div className="space-y-5">
      <PageTitle
        title="House"
        sub="Every room and place: what happens to its contents, the special items that need attention, where it is up to, and photos."
        actions={<Button variant="primary" onClick={() => setAdding(true)}><Icon name="plus" className="size-4" /> Add room or place</Button>}
      />
      {(['room', 'place'] as const).map((kind) => (
        <section key={kind} className="space-y-2">
          <h2 className="section-label">{kind === 'room' ? 'Rooms' : 'Places'}</h2>
          <div className="grid gap-3 desk:grid-cols-3">
            {group(kind).map((a) => <AreaCard key={a.id} area={a} onOpen={() => go('house', a.id)} />)}
          </div>
        </section>
      ))}
      <ItemsOverview />
      {adding && <AreaEditor area={null} onClose={() => setAdding(false)} />}
    </div>
  )
}

function AreaCard({ area, onOpen }: { area: Area; onOpen: () => void }) {
  const data = useApp((s) => s.data!)
  const photo = data.photos.find((p) => p.area_id === area.id && p.content_type.startsWith('image/'))
  const open = data.tasks.filter((t) => t.area_id === area.id && t.state === 'active' && t.status !== 'done').length
  const items = data.items.filter((i) => i.area_id === area.id && !i.done).length
  return (
    <button onClick={onOpen} className="card flex gap-3 overflow-hidden p-3 text-left hover:border-accent">
      {photo ? <img src={photoUrl(photo.id)} alt="" className="size-16 shrink-0 rounded-lg object-cover" loading="lazy" /> : <span className="grid size-16 shrink-0 place-items-center rounded-lg bg-accent-soft text-accent"><Icon name="house" /></span>}
      <span className="min-w-0 flex-1 space-y-1">
        <span className="block font-semibold">{area.name}</span>
        <span className="flex flex-wrap gap-1"><Pill tone={tone(area.status)}>{AREA_STATUS_LABEL[area.status]}</Pill>{open > 0 && <Pill>{open} open task{open === 1 ? '' : 's'}</Pill>}{items > 0 && <Pill>{items} item{items === 1 ? '' : 's'} to deal with</Pill>}</span>
        {area.decision && <span className="block truncate text-note text-muted">{area.decision}</span>}
      </span>
    </button>
  )
}

function AreaDetail({ area }: { area: Area }) {
  const { data, go, editTask } = useApp()
  const [editing, setEditing] = useState(false)
  const tasks = data!.tasks.filter((t) => t.area_id === area.id && t.state !== 'rejected')
  const setStatus = (status: AreaStatus) => save((force) => api.patch(`/areas/${area.id}`, { status, version: area.version, force }))
  return (
    <div className="space-y-5">
      <button className="link text-sm" onClick={() => go('house')}>Back to the house</button>
      <PageTitle title={area.name} sub={area.kind === 'room' ? 'Room' : 'Place'} actions={<Button onClick={() => setEditing(true)}>Edit</Button>} />
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Where it is up to">
        {STATUSES.map((s) => (
          <button key={s} onClick={() => void setStatus(s)} className={`rounded-full border px-3 py-1 text-sm ${area.status === s ? 'border-accent bg-accent-soft font-semibold text-accent' : 'border-line bg-field text-muted'}`}>
            {AREA_STATUS_LABEL[s]}
          </button>
        ))}
      </div>
      <div className="grid gap-5 desk:grid-cols-[3fr_2fr]">
        <div className="space-y-5">
          <section className="card space-y-3 p-4">
            <h2 className="section-label">What happens to its contents</h2>
            {area.decision ? <p className="whitespace-pre-wrap">{area.decision}</p> : <p className="empty">Not decided yet, for example "Dump all but the photo albums".</p>}
            {area.notes && (<><h2 className="section-label pt-2">Notes</h2><p className="whitespace-pre-wrap">{area.notes}</p></>)}
          </section>
          <RoomItems areaId={area.id} />
          <section className="card">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-3 py-2">
              <h2 className="text-lg font-semibold">Tasks and repairs</h2>
              <span className="flex gap-2">
                <Button size="sm" onClick={() => editTask('new', { area_id: area.id, category: 'Repairs' })}><Icon name="plus" className="size-4" /> Repair</Button>
                <Button size="sm" onClick={() => editTask('new', { area_id: area.id })}><Icon name="plus" className="size-4" /> Task</Button>
              </span>
            </div>
            <TaskList tasks={tasks} empty="No tasks here yet." />
          </section>
        </div>
        <section className="card p-4"><Photos areaId={area.id} /></section>
      </div>
      {editing && <AreaEditor area={area} onClose={() => setEditing(false)} />}
    </div>
  )
}

function AreaEditor({ area, onClose }: { area: Area | null; onClose: () => void }) {
  const { go, data } = useApp()
  const { form, set } = useForm({ name: area?.name ?? '', kind: area?.kind ?? 'room', decision: area?.decision ?? '', notes: area?.notes ?? '' })
  return (
    <EditPanel
      title={area ? `Edit ${area.name}` : 'Add room or place'}
      path="/areas"
      record={area}
      valid={!!form.name.trim()}
      onClose={() => { onClose(); if (area && !data!.areas.some((a) => a.id === area.id)) go('house') }}
      onSaved={(row) => !area && go('house', row.id)}
      body={() => ({ name: form.name.trim(), kind: form.kind, decision: orNull(form.decision), notes: orNull(form.notes), ...(area ? {} : { sort_order: (data!.areas.length + 1) * 10 }) })}
    >
      <Field label="Name"><input className="field" value={form.name} onChange={(e) => set('name', e.target.value)} autoFocus /></Field>
      <Field label="Kind">
        <select className="field" value={form.kind} onChange={(e) => set('kind', e.target.value as Area['kind'])}>
          <option value="room">Room</option>
          <option value="place">Place (garden, garage, utilities…)</option>
        </select>
      </Field>
      <Field label="What happens to its contents"><textarea className="field min-h-20" value={form.decision} onChange={(e) => set('decision', e.target.value)} placeholder="Dump most, donate the furniture, keep the albums" /></Field>
      <Field label="Notes"><textarea className="field min-h-24" value={form.notes} onChange={(e) => set('notes', e.target.value)} /></Field>
    </EditPanel>
  )
}
