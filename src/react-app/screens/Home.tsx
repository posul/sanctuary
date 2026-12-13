import { addDays } from '../../shared/dates'
import { scheduleTree } from '../../shared/tree'
import { OUTCOME_LABEL, REPAID_LABEL, TARGET_LABEL } from '../../shared/types'
import { Icon } from '../components/Icon'
import { TaskList } from '../components/TaskRow'
import { Button, Owners, PageTitle, Pill } from '../components/ui'
import { fmtDate, fmtDay, money, todayIso } from '../lib/format'
import { useApp } from '../store/app'
import { editorName } from '../lib/editors'

export function Home() {
  const data = useApp((s) => s.data!)
  const { go, editTask } = useApp()
  const today = todayIso()
  const me = data.me
  const active = data.tasks.filter((t) => t.state === 'active')
  const open = active.filter((t) => t.status !== 'done')
  const drafts = data.tasks.filter((t) => t.state === 'draft')
  const soon = addDays(today, 21)
  const mine = open.filter((t) => t.owners.includes(me.id) && (!t.due_date || t.due_date <= soon)).sort((a, b) => (a.due_date ?? '9').localeCompare(b.due_date ?? '9'))
  const overdue = open.filter((t) => t.due_date && t.due_date < today)
  const nextTrip = data.trips.find((t) => t.end_date >= today)
  const sch = scheduleTree(active.map((t) => ({ ...t, done: t.status === 'done' })), { today, target: data.project.target_date })
  const late = data.project.target_date && sch.end && sch.end >= data.project.target_date
  const owed = data.costs.filter((c) => c.repaid_by !== 'shared' && c.repaid_by !== 'not_set' && !c.reimbursed_on)
  const since = me.previous_visit_at
  const changes = since
    ? [
        ...data.tasks.filter((t) => t.last_edited_at && t.last_edited_at > since && t.last_edited_by !== me.id).map((t) => ({ at: t.last_edited_at!, by: t.last_edited_by, ref: { type: 'task', id: t.id }, what: `Task: ${t.title}`, open: () => editTask(t.id) })),
        ...data.photos.filter((p) => p.created_at > since && p.created_by !== me.id).map((p) => ({ at: p.created_at, by: p.created_by, ref: { type: 'photo', id: p.id }, what: `Photo${p.note ? `: ${p.note}` : ''}`, open: () => (p.area_id ? go('house', p.area_id) : p.task_id ? editTask(p.task_id) : go('house')) })),
        ...data.costs.filter((c) => c.last_edited_at && c.last_edited_at > since && c.last_edited_by !== me.id).map((c) => ({ at: c.last_edited_at!, by: c.last_edited_by, ref: { type: 'cost', id: c.id }, what: `Cost: ${c.title}`, open: () => go('costs') })),
        ...data.areas.filter((a) => a.last_edited_at && a.last_edited_at > since && a.last_edited_by !== me.id).map((a) => ({ at: a.last_edited_at!, by: a.last_edited_by, ref: { type: 'area', id: a.id }, what: `Room: ${a.name}`, open: () => go('house', a.id) })),
      ].sort((a, b) => b.at.localeCompare(a.at))
    : []
  const roomsDone = data.areas.filter((a) => a.status === 'cleared' || a.status === 'cleaned').length

  return (
    <div className="space-y-5">
      <PageTitle title={`Hello, ${me.name}`} sub={`${data.project.address}${data.project.outcome !== 'undecided' ? ` · to ${OUTCOME_LABEL[data.project.outcome].toLowerCase()}` : ' · sell or rent not decided yet'}${data.project.target_date ? ` · ${TARGET_LABEL[data.project.outcome]} ${fmtDate(data.project.target_date)}` : ''}`} />
      <div className="grid grid-cols-2 gap-3 desk:grid-cols-4">
        <Stat label="Drafts to review" value={drafts.length} tone={drafts.length ? 'warn' : undefined} onClick={() => go('tasks')} />
        <Stat label="Open tasks" value={open.length} sub={`${active.length - open.length} done`} onClick={() => go('tasks')} />
        <Stat label="Overdue" value={overdue.length} tone={overdue.length ? 'danger' : undefined} onClick={() => go('tasks')} />
        <Stat label="Rooms cleared" value={`${roomsDone} of ${data.areas.length}`} onClick={() => go('house')} />
      </div>
      {late && (
        <p className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          The plan finishes {fmtDate(sch.end)}, after the target date. Look at the critical path on the Gantt chart.
        </p>
      )}
      <div className="grid gap-5 desk:grid-cols-[3fr_2fr]">
        <section className="card">
          <div className="flex items-center justify-between border-b border-line px-3 py-2">
            <h2 className="text-lg font-semibold">Yours, next three weeks</h2>
            <Button size="sm" onClick={() => editTask('new', { owners: [me.id] })}><Icon name="plus" className="size-4" /> Add</Button>
          </div>
          <TaskList tasks={mine} empty="Nothing due for you in the next three weeks." />
          {overdue.filter((t) => !t.owners.includes(me.id)).length > 0 && (
            <>
              <h3 className="border-y border-line px-3 py-2 font-semibold text-danger">Overdue for others</h3>
              <TaskList tasks={overdue.filter((t) => !t.owners.includes(me.id))} empty="" />
            </>
          )}
        </section>
        <div className="space-y-5">
          <section className="card p-4">
            <span className="section-label">Next trip</span>
            {nextTrip ? (
              <button className="mt-1 block w-full text-left" onClick={() => go('trips', nextTrip.id)}>
                <p className="text-lg font-semibold">{nextTrip.title}</p>
                <p className="text-muted">{fmtDay(nextTrip.start_date)} to {fmtDay(nextTrip.end_date)}</p>
                <div className="mt-2 flex items-center gap-2">
                  <Owners ids={nextTrip.people} />
                  <Pill tone="trip">{open.filter((t) => t.trip_id === nextTrip.id).length} tasks planned</Pill>
                </div>
              </button>
            ) : (
              <p className="empty mt-1">No trip planned. <button className="link" onClick={() => go('trips')}>Add one</button></p>
            )}
          </section>
          {owed.length > 0 && (
            <section className="card p-4">
              <span className="section-label">Waiting to be reimbursed</span>
              <ul className="mt-1 text-sm">
                {data.people.map((p) => {
                  const sum = owed.filter((c) => c.paid_by === p.id).reduce((s, c) => s + c.amount_cents, 0)
                  return sum ? <li key={p.id} className="flex justify-between"><span>{p.name}</span><span>{money(sum)}</span></li> : null
                })}
              </ul>
              <p className="mt-1 text-label text-muted">{REPAID_LABEL.mum_estate} or {REPAID_LABEL.future_rent.toLowerCase()}.</p>
            </section>
          )}
          <section className="card p-4">
            <span className="section-label">Changes since your last visit</span>
            {changes.length ? (
              <ul className="mt-1 space-y-1 text-sm">
                {changes.slice(0, 12).map((c, i) => (
                  <li key={i}>
                    <button className="text-left hover:text-accent" onClick={c.open}>
                      <span className="font-semibold">{editorName(data, c.by, c.ref)}</span> · {c.what}
                    </button>
                  </li>
                ))}
                {changes.length > 12 && <li className="text-muted">and {changes.length - 12} more</li>}
              </ul>
            ) : (
              <p className="empty mt-1">Nothing new from the others.</p>
            )}
          </section>
        </div>
      </div>
    </div>
  )
}

function Stat({ label, value, sub, tone, onClick }: { label: string; value: number | string; sub?: string; tone?: 'warn' | 'danger'; onClick: () => void }) {
  const t = tone === 'warn' ? 'text-warn' : tone === 'danger' ? 'text-danger' : 'text-ink'
  return (
    <button onClick={onClick} className="card px-4 py-3 text-left hover:border-accent">
      <span className="section-label">{label}</span>
      <p className={`font-display text-2xl font-semibold desk:text-3xl ${t}`}>{value}</p>
      {sub && <p className="text-label text-muted">{sub}</p>}
    </button>
  )
}
