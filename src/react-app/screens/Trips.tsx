import { useState } from 'react'
import type { Trip } from '../../shared/types'
import { EditPanel } from '../components/Edit'
import { orNull, useForm } from '../lib/form'
import { Icon } from '../components/Icon'
import { PhotoGrid } from '../components/Photos'
import { TaskList } from '../components/TaskRow'
import { Avatar, Button, Field, PageTitle, PeoplePicker, Pill } from '../components/ui'
import { fmtDay, money, todayIso } from '../lib/format'
import { useApp } from '../store/app'
import { DateInput } from '../components/DateInput'
import { followOn } from '../../shared/dates'

const nights = (t: Trip) => Math.round((Date.parse(t.end_date) - Date.parse(t.start_date)) / 86_400_000)

export function Trips() {
  const { data, pageArg, go } = useApp()
  const [editing, setEditing] = useState<Trip | 'new' | null>(null)
  const today = todayIso()
  const trips = [...data!.trips].sort((a, b) => a.start_date.localeCompare(b.start_date))
  const trip = trips.find((t) => t.id === pageArg)
  if (trip) return <TripDetail trip={trip} />
  const upcoming = trips.filter((t) => t.end_date >= today)
  const past = trips.filter((t) => t.end_date < today).reverse()
  return (
    <div className="space-y-5">
      <PageTitle
        title="Trips"
        sub="Trips to Tamworth. Each one gathers its tasks, who is going and what got done."
        actions={<Button variant="primary" onClick={() => setEditing('new')}><Icon name="plus" className="size-4" /> Add trip</Button>}
      />
      <TripCards trips={upcoming} empty="No trips planned yet. Add one when the dates are known." onOpen={(t) => go('trips', t.id)} />
      {past.length > 0 && (
        <>
          <h2 className="section-label">Past trips</h2>
          <TripCards trips={past} empty="" onOpen={(t) => go('trips', t.id)} />
        </>
      )}
      {editing && <TripEditor trip={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  )
}

function TripCards({ trips, empty, onOpen }: { trips: Trip[]; empty: string; onOpen: (t: Trip) => void }) {
  const data = useApp((s) => s.data!)
  if (!trips.length) return empty ? <p className="empty">{empty}</p> : null
  return (
    <div className="grid gap-3 desk:grid-cols-2">
      {trips.map((t) => {
        const tasks = data.tasks.filter((k) => k.trip_id === t.id && k.state === 'active')
        const done = tasks.filter((k) => k.status === 'done').length
        return (
          <button key={t.id} onClick={() => onOpen(t)} className="card space-y-2 p-4 text-left hover:border-accent">
            <div className="flex items-start justify-between gap-2">
              <h3 className="text-lg font-semibold">{t.title}</h3>
              <Pill tone="trip">{nights(t)} night{nights(t) === 1 ? '' : 's'}</Pill>
            </div>
            <p className="text-muted">{fmtDay(t.start_date)} to {fmtDay(t.end_date)}</p>
            {t.purpose && <p className="line-clamp-2 text-sm">{t.purpose}</p>}
            <div className="flex items-center justify-between">
              <span className="flex gap-1">{t.people.map((p) => <Avatar key={p} person={data.people.find((x) => x.id === p)} />)}</span>
              <span className="text-note text-muted">{tasks.length ? `${done} of ${tasks.length} tasks done` : 'No tasks yet'}</span>
            </div>
          </button>
        )
      })}
    </div>
  )
}

function TripDetail({ trip }: { trip: Trip }) {
  const { data, go, editTask } = useApp()
  const [editing, setEditing] = useState(false)
  const tasks = data!.tasks.filter((t) => t.trip_id === trip.id && t.state !== 'rejected')
  const costs = data!.costs.filter((c) => c.trip_id === trip.id)
  const taskIds = new Set(tasks.map((t) => t.id))
  const tripPhotos = data!.photos.filter((p) => p.task_id != null && taskIds.has(p.task_id))
  return (
    <div className="space-y-5">
      <button className="link text-sm" onClick={() => go('trips')}>Back to trips</button>
      <PageTitle
        title={trip.title}
        sub={`${fmtDay(trip.start_date)} to ${fmtDay(trip.end_date)}`}
        actions={<Button onClick={() => setEditing(true)}>Edit trip</Button>}
      />
      <div className="grid gap-5 desk:grid-cols-[3fr_2fr]">
        <div className="space-y-5">
          <section className="card">
            <div className="flex items-center justify-between border-b border-line px-3 py-2">
              <h2 className="text-lg font-semibold">Tasks for this trip</h2>
              <Button size="sm" onClick={() => editTask('new', { trip_id: trip.id, start_date: trip.start_date, due_date: trip.end_date })}><Icon name="plus" className="size-4" /> Add</Button>
            </div>
            <TaskList tasks={tasks} empty="No tasks on this trip yet." />
          </section>
          <section className="card space-y-2 p-4">
            <h2 className="section-label">After the trip</h2>
            {trip.report ? <p className="whitespace-pre-wrap">{trip.report}</p> : <p className="empty">No report yet. Add what got done and what is left when you get back.</p>}
          </section>
        </div>
        <div className="space-y-5">
          <section className="card space-y-3 p-4">
            <h2 className="section-label">Going</h2>
            {trip.people.length ? (
              <div className="flex flex-wrap gap-2">
                {trip.people.map((id) => {
                  const p = data!.people.find((x) => x.id === id)
                  return <span key={id} className="inline-flex items-center gap-1.5"><Avatar person={p} /> {p?.name}</span>
                })}
              </div>
            ) : <p className="empty">Nobody yet.</p>}
            {trip.purpose && (<><h2 className="section-label pt-2">Purpose</h2><p className="whitespace-pre-wrap">{trip.purpose}</p></>)}
          </section>
          <section className="card space-y-2 p-4">
            <h2 className="section-label">Costs on this trip</h2>
            {costs.length ? (
              <ul className="space-y-1">
                {costs.map((c) => <li key={c.id} className="flex justify-between gap-2"><span>{c.title}</span><span className="tabular-nums">{money(c.amount_cents)}</span></li>)}
              </ul>
            ) : <p className="empty">No costs yet.</p>}
          </section>
          <section className="card space-y-2 p-4">
            <h2 className="section-label">Photos from this trip's tasks</h2>
            {tripPhotos.length ? <PhotoGrid photos={tripPhotos} size="sm" /> : <p className="empty">No photos yet. Add them on a task or a room.</p>}
          </section>
        </div>
      </div>
      {editing && <TripEditor trip={trip} onClose={() => setEditing(false)} />}
    </div>
  )
}

function TripEditor({ trip, onClose }: { trip: Trip | null; onClose: () => void }) {
  const go = useApp((s) => s.go)
  const { form, set, setForm } = useForm({
    title: trip?.title ?? '',
    start_date: trip?.start_date ?? '',
    end_date: trip?.end_date ?? '',
    purpose: trip?.purpose ?? '',
    report: trip?.report ?? '',
    people: trip?.people ?? [],
  })
  const valid = !!form.title.trim() && !!form.start_date && !!form.end_date && form.end_date >= form.start_date
  return (
    <EditPanel
      title={trip ? `Edit ${trip.title}` : 'Add trip'}
      path="/trips"
      record={trip}
      valid={valid}
      onClose={onClose}
      onSaved={(row) => !trip && go('trips', row.id)}
      body={() => ({ ...form, title: form.title.trim(), purpose: orNull(form.purpose), report: orNull(form.report) })}
    >
      <Field label="Name"><input className="field" value={form.title} onChange={(e) => set('title', e.target.value)} placeholder="Easter big sort" autoFocus /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="From"><DateInput value={form.start_date} onChange={(v) => setForm((f) => ({ ...f, start_date: v, end_date: followOn(v, f.end_date) }))} /></Field>
        <Field label="To"><DateInput value={form.end_date} after={form.start_date} onChange={(v) => set('end_date', v)} /></Field>
      </div>
      {form.end_date && form.start_date && form.end_date < form.start_date && <p className="text-sm text-danger">The trip ends before it starts.</p>}
      <div><span className="section-label mb-1 block">Going</span><PeoplePicker value={form.people} onChange={(v) => set('people', v)} /></div>
      <Field label="Purpose"><textarea className="field min-h-20" value={form.purpose} onChange={(e) => set('purpose', e.target.value)} /></Field>
      {trip && <Field label="After the trip: what got done"><textarea className="field min-h-28" value={form.report} onChange={(e) => set('report', e.target.value)} /></Field>}
    </EditPanel>
  )
}
