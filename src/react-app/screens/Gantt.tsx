// Gantt chart: trips and active tasks on one time line, dependencies drawn, critical path in red.
// Click a bar or name to edit; double-click an empty spot in a row's lane, or use Add task, to add one.
import { useMemo, useState } from 'react'
import { addDays, fromDay, toDay } from '../../shared/dates'
import { lastFinish } from '../../shared/schedule'
import { orderTree, scheduleTree } from '../../shared/tree'
import { TARGET_LABEL, TASK_CATEGORIES } from '../../shared/types'
import { Icon } from '../components/Icon'
import { Button, Owners, PageTitle, Pill } from '../components/ui'
import { fmtDate, fmtShort, todayIso } from '../lib/format'
import { useApp } from '../store/app'

const ROW = 34
const HEAD = 44
const LABEL_W = 300
const ZOOMS = { Months: 4, Weeks: 12, Days: 30 } as const
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

type Row =
  | { kind: 'group'; label: string; category?: string }
  | { kind: 'trip'; id: number; label: string; start: string; finish: string; people: number[] }
  | { kind: 'task'; id: number; label: string; start: string; finish: string; critical: boolean; conflict: boolean; floating: boolean; done: boolean; owners: number[]; slack: number; depends_on: number[]; level: number; summary: boolean }

export function Gantt() {
  const data = useApp((s) => s.data!)
  const editTask = useApp((s) => s.editTask)
  const [zoom, setZoom] = useState<keyof typeof ZOOMS>('Weeks')
  const [hideDone, setHideDone] = useState(false)
  const [criticalOnly, setCriticalOnly] = useState(false)
  const [folded, setFolded] = useState<Set<number>>(() => new Set())
  const fold = (id: number) => setFolded((f) => { const n = new Set(f); if (n.has(id)) n.delete(id); else n.add(id); return n })
  const today = todayIso()
  const lease = data.project.target_date
  const outcome = data.project.outcome
  const ppd = ZOOMS[zoom]

  const { rows, start, days, end, cycle } = useMemo(() => {
    const active = data.tasks.filter((t) => t.state === 'active')
    const sch = scheduleTree(active.map((t) => ({ ...t, done: t.status === 'done' })), { today, target: lease })
    // Subtasks follow their parent (whatever their own category); a tree sits under its top task's category.
    const sorted = [...active].sort((a, b) => sch.tasks.get(a.id)!.start.localeCompare(sch.tasks.get(b.id)!.start) || a.id - b.id)
    let root = ''
    const tree = orderTree(sorted).map((e) => ({ ...e, cat: e.level === 1 ? (root = e.task.category) : root }))
    // Subtasks of a folded task are hidden (and theirs).
    const hidden = new Set<number>()
    for (const { task: t } of tree) if (t.parent_id != null && (folded.has(t.parent_id) || hidden.has(t.parent_id))) hidden.add(t.id)
    const rows: Row[] = []
    if (data.trips.length) {
      rows.push({ kind: 'group', label: 'Trips to Tamworth' })
      for (const t of data.trips) rows.push({ kind: 'trip', id: t.id, label: t.title, start: t.start_date, finish: t.end_date, people: t.people })
    }
    for (const cat of TASK_CATEGORIES) {
      const list = tree
        .filter((e) => e.cat === cat)
        .map((e) => ({ t: e.task, level: e.level, p: sch.tasks.get(e.task.id)! }))
        .filter(({ t, p }) => (!hideDone || t.status !== 'done') && (!criticalOnly || p.critical) && !hidden.has(t.id))
      if (!list.length) continue
      rows.push({ kind: 'group', label: cat, category: cat })
      for (const { t, p, level } of list) {
        rows.push({ kind: 'task', id: t.id, label: t.title, start: p.start, finish: p.finish, critical: p.critical, conflict: p.conflict, floating: p.floating, done: t.status === 'done', owners: t.owners, slack: p.slack, depends_on: t.depends_on, level, summary: sch.summaries.has(t.id) })
      }
    }
    const dates = [today, ...rows.flatMap((r) => ('start' in r ? [r.start, r.finish] : [])), ...(lease ? [lease] : [])]
    const lo = toDay(dates.reduce((a, b) => (a < b ? a : b))) - 7
    const hi = toDay(dates.reduce((a, b) => (a > b ? a : b))) + 21
    // Start on the 1st of a month so the month labels line up.
    const first = fromDay(lo).slice(0, 8) + '01'
    return { rows, start: first, days: hi - toDay(first) + 1, end: lastFinish(sch), cycle: sch.cycle }
  }, [data, today, lease, hideDone, criticalOnly, folded])

  const x = (iso: string) => (toDay(iso) - toDay(start)) * ppd
  const width = days * ppd
  const yOf = new Map<number, number>()
  rows.forEach((r, i) => r.kind === 'task' && yOf.set(r.id, HEAD + i * ROW + ROW / 2))
  const months: string[] = []
  for (let d = start; toDay(d) < toDay(start) + days; d = addDays(d.slice(0, 8) + '28', 7).slice(0, 8) + '01') months.push(d)
  const height = HEAD + rows.length * ROW
  const criticalCount = rows.filter((r) => r.kind === 'task' && r.critical).length
  const unscheduled = data.tasks.filter((t) => t.state === 'active' && !t.start_date && !t.due_date && !t.depends_on.length).length

  return (
    <div>
      <PageTitle
        title="Gantt"
        sub={
          <>
            Planned finish {end ? fmtDate(end) : 'not known yet'}
            {lease ? ` · ${TARGET_LABEL[outcome]} ${fmtDate(lease)}` : ' · no target date yet (Settings)'} · {criticalCount ? `${criticalCount} on the critical path` : lease ? "everything has slack before the target" : "no critical path yet"}
          </>
        }
        actions={
          <>
            <div className="flex rounded-lg border border-line bg-surface p-0.5">
              {(Object.keys(ZOOMS) as (keyof typeof ZOOMS)[]).map((z) => (
                <button key={z} className={`rounded-md px-2.5 py-1 text-sm ${zoom === z ? 'bg-accent-soft font-semibold text-accent' : 'text-muted'}`} onClick={() => setZoom(z)}>
                  {z}
                </button>
              ))}
            </div>
            <Button onClick={() => setCriticalOnly((v) => !v)} variant={criticalOnly ? 'primary' : 'plain'}>Critical path only</Button>
            <Button onClick={() => setHideDone((v) => !v)} variant={hideDone ? 'primary' : 'plain'}>Hide done</Button>
            <Button variant="primary" onClick={() => editTask('new')}><Icon name="plus" className="size-4" /> Add task</Button>
          </>
        }
      />
      {cycle.length > 0 && (
        <p className="mb-3 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          Some tasks wait for each other in a loop ({cycle.map((id) => `#${id}`).join(', ')}). Remove one of the links.
        </p>
      )}
      {unscheduled > 0 && (
        <p className="mb-3 text-sm text-muted">
          {unscheduled} {unscheduled === 1 ? 'task has' : 'tasks have'} no dates yet and {unscheduled === 1 ? 'is' : 'are'} shown from today with a dashed outline.
        </p>
      )}
      {rows.length === 0 ? (
        <p className="empty">Nothing on the Gantt chart yet. Accept some draft tasks, or add a task or trip.</p>
      ) : (
        <div className="card flex overflow-hidden">
          <div className="shrink-0 border-r border-line bg-surface" style={{ width: `min(${LABEL_W}px, 42vw)` }}>
            <div style={{ height: HEAD }} className="border-b border-line" />
            {rows.map((r, i) =>
              r.kind === 'group' ? (
                <div key={`g${i}`} style={{ height: ROW }} className="flex items-center justify-between bg-bg/60 px-3">
                  <span className="section-label">{r.label}</span>
                  {r.category && (
                    <button className="text-muted hover:text-accent" onClick={() => editTask('new', { category: r.category })} aria-label={`Add a ${r.label} task`} title="Add a task here">
                      <Icon name="plus" className="size-4" />
                    </button>
                  )}
                </div>
              ) : (
                <button
                  key={`${r.kind}${r.id}`}
                  className={`flex w-full items-center gap-2 pr-3 text-left text-sm hover:bg-accent-soft ${r.kind === 'task' && r.summary ? 'font-semibold' : ''}`}
                  style={{ height: ROW, paddingLeft: `${0.75 + (r.kind === 'task' ? r.level - 1 : 0) * 1.1}rem` }}
                  onClick={() => (r.kind === 'task' ? editTask(r.id) : useApp.getState().go('trips', r.id))}
                  title={r.label}
                >
                  {r.kind === 'task' && r.summary && (
                    <span
                      role="button"
                      tabIndex={0}
                      className="-ml-1 rounded p-0.5 text-muted hover:text-ink"
                      onClick={(e) => { e.stopPropagation(); fold(r.id) }}
                      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); fold(r.id) } }}
                      aria-label={folded.has(r.id) ? 'Show subtasks' : 'Hide subtasks'}
                      title={folded.has(r.id) ? 'Show subtasks' : 'Hide subtasks'}
                    >
                      <Icon name="chevron" className={`size-4 transition-transform ${folded.has(r.id) ? '' : 'rotate-90'}`} />
                    </span>
                  )}
                  {r.kind === 'task' && r.conflict && <span title="Starts before something it waits for has finished"><Icon name="warn" className="size-4 text-warn" /></span>}
                  <span className={`truncate ${r.kind === 'task' && r.done ? 'text-muted line-through' : ''}`}>{r.label}</span>
                  <span className="flex-1" />
                  <Owners ids={r.kind === "task" ? r.owners : r.people} quiet />
                </button>
              ),
            )}
          </div>
          <div className="relative flex-1 overflow-x-auto">
            <div className="relative" style={{ width, height }}>
              {/* Month header and grid */}
              {months.map((m) => (
                <div key={m} className="absolute top-0 border-l border-line" style={{ left: x(m), height }}>
                  <span className="absolute top-2 left-1.5 text-label font-semibold whitespace-nowrap text-muted">
                    {MONTHS[Number(m.slice(5, 7)) - 1]}
                    {m.slice(5, 7) === '01' || m === start ? ` ${m.slice(0, 4)}` : ''}
                  </span>
                </div>
              ))}
              <div className="absolute inset-x-0 border-b border-line" style={{ top: HEAD - 1 }} />
              {/* Today and target lines */}
              <div className="absolute w-px bg-accent" style={{ left: x(today), top: HEAD - 16, height: height - HEAD + 16 }}>
                <span className="absolute -top-0.5 left-1 text-tiny font-semibold text-accent">Today</span>
              </div>
              {lease && (
                <div className="absolute border-l-2 border-dashed border-trip" style={{ left: x(lease), top: HEAD - 16, height: height - HEAD + 16 }}>
                  <span className="absolute -top-0.5 left-1 text-tiny font-semibold whitespace-nowrap text-trip">{TARGET_LABEL[outcome][0].toUpperCase() + TARGET_LABEL[outcome].slice(1)} {fmtShort(lease)}</span>
                </div>
              )}
              {/* Rows */}
              {rows.map((r, i) => {
                const top = HEAD + i * ROW
                if (r.kind === 'group') return <div key={`gb${i}`} className="absolute inset-x-0 bg-bg/60" style={{ top, height: ROW }} />
                const lane = (
                  <div
                    key={`lane${r.kind}${r.id}`}
                    className="absolute inset-x-0"
                    style={{ top, height: ROW }}
                    onDoubleClick={(e) => {
                      const rect = e.currentTarget.getBoundingClientRect()
                      const day = addDays(start, Math.floor((e.clientX - rect.left) / ppd))
                      editTask('new', { start_date: day, ...(r.kind === 'trip' ? { trip_id: r.id } : {}) })
                    }}
                    title="Double-click to add a task starting here"
                  />
                )
                const left = x(r.start)
                const w = Math.max(ppd, x(r.finish) + ppd - left)
                const tone =
                  r.kind === 'trip'
                    ? 'bg-trip text-white'
                    : r.done
                      ? 'bg-line text-muted'
                      : r.critical
                        ? 'bg-danger text-white'
                        : 'bg-accent text-on-accent'
                if (r.kind === 'task' && r.summary) {
                  // A task with subtasks: a bracket spanning them, not a bar of its own.
                  return [
                    lane,
                    <button
                      key={`sum${r.id}`}
                      className={`absolute ${r.done ? 'text-line' : r.critical ? 'text-danger' : 'text-ink/70'}`}
                      style={{ top: top + 12, height: ROW - 24, left, width: w }}
                      onClick={() => editTask(r.id)}
                      title={`${r.label} (subtasks)\n${fmtDate(r.start)} to ${fmtDate(r.finish)}`}
                    >
                      <span className="absolute inset-x-0 top-0 h-1.5 rounded-sm bg-current" />
                      <span className="absolute top-0 left-0 h-full w-1 rounded-b-sm bg-current" />
                      <span className="absolute top-0 right-0 h-full w-1 rounded-b-sm bg-current" />
                    </button>,
                  ]
                }
                return [
                  lane,
                  <button
                    key={`bar${r.kind}${r.id}`}
                    className={`absolute flex items-center overflow-hidden rounded-md px-1.5 text-label font-semibold whitespace-nowrap shadow-sm hover:brightness-110 ${tone} ${r.kind === 'task' && r.floating ? 'border-2 border-dashed border-ink/40 opacity-70' : ''}`}
                    style={{ top: top + 7, height: ROW - 14, left, width: w }}
                    onClick={() => (r.kind === 'task' ? editTask(r.id) : useApp.getState().go('trips', r.id))}
                    title={`${r.label}\n${fmtDate(r.start)} to ${fmtDate(r.finish)}${r.kind === 'task' ? `\n${r.critical ? 'On the critical path' : `${r.slack} days of slack`}` : ''}`}
                  >
                    {w > 60 ? r.label : ''}
                  </button>,
                ]
              })}
              {/* Dependency arrows */}
              <svg className="pointer-events-none absolute inset-0" width={width} height={height}>
                <defs>
                  <marker id="dep-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto">
                    <path d="M0 0L10 5L0 10z" fill="var(--color-muted)" />
                  </marker>
                </defs>
                {rows.flatMap((r) =>
                  r.kind !== 'task'
                    ? []
                    : r.depends_on
                        .filter((d) => yOf.has(d))
                        .map((d) => {
                          const dep = rows.find((q) => q.kind === 'task' && q.id === d) as Extract<Row, { kind: 'task' }>
                          const x1 = x(dep.finish) + ppd
                          const y1 = yOf.get(d)!
                          const x2 = x(r.start)
                          const y2 = yOf.get(r.id)!
                          const mid = Math.max(x1 + 6, Math.min(x2 - 6, x1 + 12))
                          return <path key={`${d}-${r.id}`} d={`M${x1} ${y1}H${mid}V${y2}H${x2 - 1}`} fill="none" stroke="var(--color-muted)" strokeWidth={1.2} markerEnd="url(#dep-arrow)" />
                        }),
                )}
              </svg>
            </div>
          </div>
        </div>
      )}
      <div className="mt-3 flex flex-wrap gap-3 text-label text-muted">
        <span className="inline-flex items-center gap-1.5"><span className="size-3 rounded bg-danger" /> Critical path</span>
        <span className="inline-flex items-center gap-1.5"><span className="size-3 rounded bg-accent" /> Has slack</span>
        <span className="inline-flex items-center gap-1.5"><span className="size-3 rounded bg-trip" /> Trip</span>
        <span className="inline-flex items-center gap-1.5"><span className="size-3 rounded bg-line" /> Done</span>
        <Pill>Double-click a lane to add a task on that day</Pill>
      </div>
    </div>
  )
}
