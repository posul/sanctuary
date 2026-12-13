// Gantt chart: trips and active tasks on one time line, dependencies drawn, critical path in red.
// Click a bar or name to edit. Drag a bar to move it, drag its right edge to change its length, and
// drag the dot after a bar onto another bar to make that task wait for it. Click an arrow to remove
// the link. Double-click an empty spot in a row's lane, or use Add task, to add one.
import { useEffect, useMemo, useRef, useState } from 'react'
import { addDays, fromDay, toDay } from '../../shared/dates'
import { lastFinish } from '../../shared/schedule'
import { orderTree, scheduleTree } from '../../shared/tree'
import type { Task } from '../../shared/types'
import { TARGET_LABEL, TASK_CATEGORIES } from '../../shared/types'
import { Icon } from '../components/Icon'
import { Button, Owners, PageTitle, Pill } from '../components/ui'
import { api } from '../lib/api'
import { confirmDialog } from '../lib/confirm'
import { fmtDate, fmtShort, todayIso } from '../lib/format'
import { save, useApp } from '../store/app'
import { LANE_SHADE, LEVEL_SHADE } from '../lib/levels'

const ROW = 34
const HEAD = 44
const LABEL_W = 300
const ZOOMS = { Months: 4, Weeks: 12, Days: 30 } as const
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const DIAMOND = 14

type TaskRow = {
  kind: 'task'; id: number; label: string; start: string; finish: string; critical: boolean; conflict: boolean; floating: boolean
  done: boolean; owners: number[]; slack: number; depends_on: number[]; level: number; summary: boolean; milestone: boolean; progress: number
}
type Row =
  | { kind: 'group'; label: string; category?: string }
  | { kind: 'trip'; id: number; label: string; start: string; finish: string; people: number[] }
  | TaskRow

/** Simple progress from status: done is all, in progress or waiting is half, to do or blocked is none. */
const progressOf = (t: Task) => (t.status === 'done' ? 1 : t.status === 'todo' || t.status === 'blocked' ? 0 : 0.5)

type Drag =
  | { mode: 'move' | 'end'; id: number; x0: number; days: number; moved: boolean }
  | { mode: 'link'; id: number; px: number; py: number }

export function Gantt() {
  const data = useApp((s) => s.data!)
  const editTask = useApp((s) => s.editTask)
  const say = useApp((s) => s.say)
  const [zoom, setZoom] = useState<keyof typeof ZOOMS>('Weeks')
  const [hideDone, setHideDone] = useState(false)
  const [criticalOnly, setCriticalOnly] = useState(false)
  const [person, setPerson] = useState<'all' | 'none' | number>('all')
  const [area, setArea] = useState<'all' | number>('all')
  const [folded, setFolded] = useState<Set<number>>(() => new Set())
  const [drag, setDrag] = useState<Drag | null>(null)
  const lanes = useRef<HTMLDivElement>(null)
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
    // Person and room filters: keep matching tasks and the tasks they are part of, for context.
    const filtering = person !== 'all' || area !== 'all'
    const matches = (t: Task) =>
      (person === 'all' || (person === 'none' ? t.owners.length === 0 : t.owners.includes(person))) && (area === 'all' || t.area_id === area)
    const keep = new Set<number>()
    if (filtering) {
      const byId = new Map(active.map((t) => [t.id, t]))
      for (const t of active) if (matches(t)) for (let p: Task | undefined = t; p && !keep.has(p.id); p = p.parent_id != null ? byId.get(p.parent_id) : undefined) keep.add(p.id)
    }
    const leafProgress = new Map(active.map((t) => [t.id, progressOf(t)]))
    const progress = (t: Task): number => {
      if (!sch.summaries.has(t.id)) return leafProgress.get(t.id)!
      const kids = active.filter((k) => k.parent_id === t.id)
      return kids.reduce((n, k) => n + progress(k), 0) / kids.length
    }

    const rows: Row[] = []
    const trips = data.trips.filter((t) => area === 'all' && (person === 'all' || (person !== 'none' && t.people.includes(person))))
    if (trips.length) {
      rows.push({ kind: 'group', label: 'Trips to Tamworth' })
      for (const t of trips) rows.push({ kind: 'trip', id: t.id, label: t.title, start: t.start_date, finish: t.end_date, people: t.people })
    }
    for (const cat of TASK_CATEGORIES) {
      const list = tree
        .filter((e) => e.cat === cat)
        .map((e) => ({ t: e.task, level: e.level, p: sch.tasks.get(e.task.id)! }))
        .filter(({ t, p }) => (!hideDone || t.status !== 'done') && (!criticalOnly || p.critical) && !hidden.has(t.id) && (!filtering || keep.has(t.id)))
      if (!list.length) continue
      rows.push({ kind: 'group', label: cat, category: cat })
      for (const { t, p, level } of list) {
        rows.push({
          kind: 'task', id: t.id, label: t.title, start: p.start, finish: p.finish, critical: p.critical, conflict: p.conflict, floating: p.floating,
          done: t.status === 'done', owners: t.owners, slack: p.slack, depends_on: t.depends_on, level, summary: sch.summaries.has(t.id),
          milestone: !!t.milestone && !sch.summaries.has(t.id), progress: progress(t),
        })
      }
    }
    const dates = [today, ...rows.flatMap((r) => ('start' in r ? [r.start, r.finish] : [])), ...(lease ? [lease] : [])]
    const lo = toDay(dates.reduce((a, b) => (a < b ? a : b))) - 7
    const hi = toDay(dates.reduce((a, b) => (a > b ? a : b))) + 21
    // Start on the 1st of a month so the month labels line up.
    const first = fromDay(lo).slice(0, 8) + '01'
    return { rows, start: first, days: hi - toDay(first) + 1, end: lastFinish(sch), cycle: sch.cycle }
  }, [data, today, lease, hideDone, criticalOnly, folded, person, area])

  const x = (iso: string) => (toDay(iso) - toDay(start)) * ppd
  const width = days * ppd
  const height = HEAD + rows.length * ROW
  const taskRows = rows.filter((r): r is TaskRow => r.kind === 'task')
  const rowIndex = new Map(rows.map((r, i) => [r.kind === 'task' ? r.id : -1, i]))
  const months: string[] = []
  for (let d = start; toDay(d) < toDay(start) + days; d = addDays(d.slice(0, 8) + '28', 7).slice(0, 8) + '01') months.push(d)
  const criticalCount = taskRows.filter((r) => r.critical && !r.summary).length
  const unscheduled = data.tasks.filter((t) => t.state === 'active' && !t.start_date && !t.due_date && !t.depends_on.length && !data.tasks.some((k) => k.parent_id === t.id)).length

  /** Where a row's bar sits, including a drag in progress. */
  const span = (r: TaskRow) => {
    let s = r.start
    let f = r.finish
    if (drag && drag.mode !== 'link' && drag.id === r.id) {
      if (drag.mode === 'move' || r.milestone) { s = addDays(s, drag.days); f = addDays(f, drag.days) }
      else f = toDay(addDays(f, drag.days)) < toDay(s) ? s : addDays(f, drag.days)
    }
    return { s, f }
  }
  const geo = (r: TaskRow) => {
    const { s, f } = span(r)
    if (r.milestone) {
      const cx = x(f) + ppd / 2
      return { left: cx - DIAMOND / 2, right: cx + DIAMOND / 2, w: DIAMOND, s, f }
    }
    const left = x(s)
    const w = Math.max(ppd, x(f) + ppd - left)
    return { left, right: left + w, w, s, f }
  }
  const yOf = (id: number) => HEAD + (rowIndex.get(id) ?? 0) * ROW + ROW / 2

  /** Make `target` wait for `source`. */
  const link = async (source: number, target: number) => {
    const t = data.tasks.find((k) => k.id === target)
    if (!t || t.depends_on.includes(source)) return
    // Refuse a loop: does `source` already wait (directly or not) for `target`?
    const waitsFor = (id: number, seen = new Set<number>()): boolean =>
      id === target || data.tasks.find((k) => k.id === id)!.depends_on.some((d) => !seen.has(d) && (seen.add(d), waitsFor(d, seen)))
    if (waitsFor(source)) return say('That would make the two tasks wait for each other.')
    await save((force) => api.patch(`/tasks/${target}`, { depends_on: [...t.depends_on, source], version: t.version, force }))
  }
  const unlink = async (source: number, target: number) => {
    const t = data.tasks.find((k) => k.id === target)
    const s = data.tasks.find((k) => k.id === source)
    if (!t || !s || !(await confirmDialog(`Remove the link? "${t.title}" will no longer wait for "${s.title}".`, { confirmLabel: 'Remove link' }))) return
    await save((force) => api.patch(`/tasks/${target}`, { depends_on: t.depends_on.filter((d) => d !== source), version: t.version, force }))
  }

  // Pointer moves and release while dragging.
  useEffect(() => {
    if (!drag) return
    const onMove = (e: PointerEvent) => {
      if (drag.mode === 'link') {
        const box = lanes.current?.getBoundingClientRect()
        if (box) setDrag({ ...drag, px: e.clientX - box.left, py: e.clientY - box.top })
        return
      }
      const dx = e.clientX - drag.x0
      setDrag({ ...drag, days: Math.round(dx / ppd), moved: drag.moved || Math.abs(dx) > 4 })
    }
    const onUp = (e: PointerEvent) => {
      setDrag(null)
      const task = data.tasks.find((t) => t.id === drag.id)
      const row = taskRows.find((r) => r.id === drag.id)
      if (!task || !row) return
      if (drag.mode === 'link') {
        const el = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-task]')
        const target = el ? Number(el.getAttribute('data-task')) : null
        if (target != null && target !== task.id) void link(task.id, target)
        return
      }
      if (!drag.moved) return editTask(task.id)
      if (!drag.days) return
      const { s, f } = span({ ...row })
      const body = row.milestone ? { start_date: f, due_date: f } : { start_date: s, due_date: f }
      void save((force) => api.patch(`/tasks/${task.id}`, { ...body, version: task.version, force }))
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp, { once: true })
    return () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }
  })

  const people = data.people.filter((p) => p.active)
  const selectClass = 'rounded-lg border border-line bg-surface px-2.5 py-1.5 text-sm'

  return (
    <div>
      <PageTitle
        title="Gantt"
        sub={
          <>
            Planned finish {end ? fmtDate(end) : 'not known yet'}
            {lease ? ` · ${TARGET_LABEL[outcome]} ${fmtDate(lease)}` : ' · no target date yet (Settings)'} · {criticalCount ? `${criticalCount} on the critical path` : lease ? 'everything has slack before the target' : 'no critical path yet'}
          </>
        }
        actions={<Button variant="primary" onClick={() => editTask('new')}><Icon name="plus" className="size-4" /> Add task</Button>}
      />
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="flex rounded-lg border border-line bg-surface p-0.5">
          {(Object.keys(ZOOMS) as (keyof typeof ZOOMS)[]).map((z) => (
            <button key={z} className={`rounded-md px-2.5 py-1 text-sm ${zoom === z ? 'bg-accent-soft font-semibold text-accent' : 'text-muted'}`} onClick={() => setZoom(z)}>
              {z}
            </button>
          ))}
        </div>
        <select className={selectClass} value={String(person)} onChange={(e) => setPerson(e.target.value === 'all' || e.target.value === 'none' ? e.target.value : Number(e.target.value))} aria-label="Whose tasks">
          <option value="all">Everyone</option>
          {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          <option value="none">Nobody yet</option>
        </select>
        <select className={selectClass} value={String(area)} onChange={(e) => setArea(e.target.value === 'all' ? 'all' : Number(e.target.value))} aria-label="Room or place">
          <option value="all">All rooms and places</option>
          {data.areas.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </select>
        <Button size="sm" onClick={() => setCriticalOnly((v) => !v)} variant={criticalOnly ? 'primary' : 'plain'}>Critical path only</Button>
        <Button size="sm" onClick={() => setHideDone((v) => !v)} variant={hideDone ? 'primary' : 'plain'}>Hide done</Button>
      </div>
      {cycle.length > 0 && (
        <p className="mb-3 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          Some tasks wait for each other in a loop ({cycle.map((id) => `#${id}`).join(', ')}). Remove one of the links.
        </p>
      )}
      {unscheduled > 0 && (
        <p className="mb-3 text-sm text-muted">
          {unscheduled} {unscheduled === 1 ? 'task has' : 'tasks have'} no dates yet and {unscheduled === 1 ? 'is' : 'are'} shown from today with a dashed outline. Drag {unscheduled === 1 ? 'it' : 'them'} into place.
        </p>
      )}
      {rows.length === 0 ? (
        <p className="empty">{person !== 'all' || area !== 'all' ? 'Nothing matches these filters.' : 'Nothing on the Gantt chart yet. Accept some draft tasks, or add a task or trip.'}</p>
      ) : (
        <div className={`card flex overflow-hidden ${drag ? 'select-none' : ''}`}>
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
                  className={`flex w-full items-center gap-2 pr-3 text-left text-sm hover:bg-accent-soft ${r.kind === 'task' ? `${LEVEL_SHADE[r.level] ?? ''} ${r.summary ? 'font-semibold' : ''}` : ''}`}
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
                  {r.kind === 'task' && r.milestone && <span className="size-2.5 shrink-0 rotate-45 bg-current text-muted" aria-label="Milestone" />}
                  {r.kind === 'task' && r.conflict && <span title="Starts before something it waits for has finished"><Icon name="warn" className="size-4 text-warn" /></span>}
                  <span className={`truncate ${r.kind === 'task' && r.done ? 'text-muted line-through' : ''}`}>{r.label}</span>
                  <span className="flex-1" />
                  <Owners ids={r.kind === 'task' ? r.owners : r.people} quiet />
                </button>
              ),
            )}
          </div>
          <div className="relative flex-1 overflow-x-auto">
            <div ref={lanes} className="relative" style={{ width, height }}>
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
                    className={`absolute inset-x-0 ${r.kind === 'task' ? (LANE_SHADE[r.level] ?? '') : ''}`}
                    style={{ top, height: ROW }}
                    onDoubleClick={(e) => {
                      const rect = e.currentTarget.getBoundingClientRect()
                      const day = addDays(start, Math.floor((e.clientX - rect.left) / ppd))
                      editTask('new', { start_date: day, ...(r.kind === 'trip' ? { trip_id: r.id } : {}) })
                    }}
                    title="Double-click to add a task starting here"
                  />
                )
                if (r.kind === 'trip') {
                  const left = x(r.start)
                  const w = Math.max(ppd, x(r.finish) + ppd - left)
                  return [
                    lane,
                    <button
                      key={`trip${r.id}`}
                      className="absolute z-[2] flex items-center overflow-hidden rounded-md bg-trip px-1.5 text-label font-semibold whitespace-nowrap text-white shadow-sm hover:brightness-110"
                      style={{ top: top + 7, height: ROW - 14, left, width: w }}
                      onClick={() => useApp.getState().go('trips', r.id)}
                      title={`${r.label}\n${fmtDate(r.start)} to ${fmtDate(r.finish)}`}
                    >
                      {w > 60 ? r.label : ''}
                    </button>,
                  ]
                }
                const g = geo(r)
                const dragging = drag && drag.mode !== 'link' && drag.id === r.id && drag.moved
                const tip = `${r.label}\n${fmtDate(g.s)}${r.milestone ? '' : ` to ${fmtDate(g.f)}`}\n${r.critical ? 'On the critical path' : `${r.slack} days of slack`}${r.progress ? `\n${Math.round(r.progress * 100)}% done` : ''}`
                const grab = (mode: 'move' | 'end') => (e: React.PointerEvent) => {
                  if (e.button !== 0) return
                  e.preventDefault()
                  e.stopPropagation()
                  setDrag({ mode, id: r.id, x0: e.clientX, days: 0, moved: false })
                }
                const linkDot = (
                  <span
                    key={`dot${r.id}`}
                    className="absolute z-10 size-3 cursor-crosshair rounded-full border-2 border-surface bg-muted opacity-0 shadow transition-opacity group-hover/lane:opacity-100 hover:bg-accent"
                    style={{ top: top + ROW / 2 - 6, left: g.right + 3 }}
                    title="Drag onto another task to make it wait for this one"
                    onPointerDown={(e) => {
                      e.preventDefault()
                      e.stopPropagation()
                      const box = lanes.current!.getBoundingClientRect()
                      setDrag({ mode: 'link', id: r.id, px: e.clientX - box.left, py: e.clientY - box.top })
                    }}
                  />
                )
                if (r.summary) {
                  // A task with subtasks: a bracket spanning them, not a bar of its own.
                  return [
                    lane,
                    <div key={`hover${r.id}`} className="group/lane absolute inset-x-0" style={{ top, height: ROW, pointerEvents: 'none' }} />,
                    <button
                      key={`sum${r.id}`}
                      data-task={r.id}
                      className={`absolute z-[2] ${r.done ? 'text-line' : r.critical ? 'text-danger' : 'text-ink/70'}`}
                      style={{ top: top + 10, height: ROW - 20, left: g.left, width: g.w }}
                      onClick={() => editTask(r.id)}
                      title={`${r.label} (subtasks)\n${fmtDate(g.s)} to ${fmtDate(g.f)}\n${Math.round(r.progress * 100)}% done`}
                    >
                      <span className="absolute inset-x-0 top-0 h-1.5 rounded-sm bg-current opacity-40" />
                      <span className="absolute top-0 left-0 h-1.5 rounded-sm bg-current" style={{ width: `${r.progress * 100}%` }} />
                      <span className="absolute top-0 left-0 h-full w-1 rounded-b-sm bg-current" />
                      <span className="absolute top-0 right-0 h-full w-1 rounded-b-sm bg-current" />
                    </button>,
                  ]
                }
                const tone = r.done ? 'bg-line text-muted' : r.critical ? 'bg-danger text-white' : 'bg-accent text-on-accent'
                if (r.milestone) {
                  return (
                    <div key={`ms${r.id}`} className="group/lane absolute inset-x-0" style={{ top: 0, height: 0 }}>
                      {lane}
                      <button
                        data-task={r.id}
                        className={`absolute z-[2] rotate-45 rounded-[2px] shadow-sm hover:brightness-110 ${tone} ${dragging ? 'ring-2 ring-ink/30' : ''} cursor-grab touch-none`}
                        style={{ top: top + ROW / 2 - DIAMOND / 2, left: g.left, width: DIAMOND, height: DIAMOND }}
                        onPointerDown={grab('move')}
                        onKeyDown={(e) => e.key === 'Enter' && editTask(r.id)}
                        title={tip}
                        aria-label={r.label}
                      />
                      <span className="pointer-events-none absolute text-label font-semibold whitespace-nowrap text-ink/80" style={{ top: top + ROW / 2 - 9, left: g.right + 18 }}>
                        {r.label} · {fmtShort(g.f)}
                      </span>
                      {linkDot}
                    </div>
                  )
                }
                return (
                  <div key={`bar${r.id}`} className="group/lane absolute inset-x-0" style={{ top: 0, height: 0 }}>
                    {lane}
                    <div
                      data-task={r.id}
                      role="button"
                      tabIndex={0}
                      className={`absolute z-[2] flex cursor-grab touch-none items-center overflow-hidden rounded-md px-1.5 text-label font-semibold whitespace-nowrap shadow-sm hover:brightness-110 ${tone} ${r.floating ? 'border-2 border-dashed border-ink/40 opacity-70' : ''} ${dragging ? 'cursor-grabbing ring-2 ring-ink/30' : ''}`}
                      style={{ top: top + 7, height: ROW - 14, left: g.left, width: g.w }}
                      onPointerDown={grab('move')}
                      onKeyDown={(e) => e.key === 'Enter' && editTask(r.id)}
                      title={tip}
                    >
                      {r.progress > 0 && !r.done && <span className="pointer-events-none absolute inset-y-0 left-0 bg-ink/25" style={{ width: `${r.progress * 100}%` }} />}
                      <span className="pointer-events-none relative">{g.w > 60 ? r.label : ''}</span>
                      {g.w >= 24 && <span className="absolute inset-y-0 right-0 w-1.5 cursor-ew-resize" onPointerDown={grab('end')} title="Drag to change the end date" />}
                    </div>
                    {dragging && (
                      <span className="pointer-events-none absolute z-[3] rounded bg-ink px-1.5 py-0.5 text-tiny whitespace-nowrap text-surface" style={{ top: top - 12, left: g.left }}>
                        {fmtShort(g.s)} to {fmtShort(g.f)}
                      </span>
                    )}
                    {linkDot}
                  </div>
                )
              })}
              {/* Dependency arrows (click one to remove the link), and the link being drawn */}
              <svg className="pointer-events-none absolute inset-0 z-[1]" width={width} height={height}>
                <defs>
                  <marker id="dep-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto">
                    <path d="M0 0L10 5L0 10z" fill="var(--color-muted)" />
                  </marker>
                </defs>
                {taskRows.flatMap((r) =>
                  r.depends_on
                    .filter((d) => rowIndex.has(d))
                    .map((d) => {
                      const dep = taskRows.find((q) => q.id === d)!
                      const x1 = geo(dep).right
                      const y1 = yOf(d)
                      const x2 = geo(r).left
                      const y2 = yOf(r.id)
                      const mid = Math.max(x1 + 6, Math.min(x2 - 6, x1 + 12))
                      const path = `M${x1} ${y1}H${mid}V${y2}H${x2 - 1}`
                      return (
                        <g key={`${d}-${r.id}`}>
                          <path d={path} fill="none" stroke="var(--color-muted)" strokeWidth={1.2} markerEnd="url(#dep-arrow)" />
                          <path d={path} fill="none" stroke="transparent" strokeWidth={7} style={{ pointerEvents: 'stroke', cursor: 'pointer' }} onClick={() => void unlink(d, r.id)}>
                            <title>{`${r.label} waits for ${dep.label}. Click to remove.`}</title>
                          </path>
                        </g>
                      )
                    }),
                )}
                {drag?.mode === 'link' && (() => {
                  const src = taskRows.find((q) => q.id === drag.id)
                  if (!src) return null
                  return <path d={`M${geo(src).right} ${yOf(src.id)}L${drag.px} ${drag.py}`} stroke="var(--color-accent)" strokeWidth={2} strokeDasharray="4 3" fill="none" markerEnd="url(#dep-arrow)" />
                })()}
              </svg>
            </div>
          </div>
        </div>
      )}
      <div className="mt-3 flex flex-wrap gap-3 text-label text-muted">
        <span className="inline-flex items-center gap-1.5"><span className="size-3 rounded bg-danger" /> Critical path</span>
        <span className="inline-flex items-center gap-1.5"><span className="size-3 rounded bg-accent" /> Has slack</span>
        <span className="inline-flex items-center gap-1.5"><span className="relative size-3 overflow-hidden rounded bg-accent"><span className="absolute inset-y-0 left-0 w-1/2 bg-ink/25" /></span> Darker part: progress</span>
        <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rotate-45 bg-accent" /> Milestone</span>
        <span className="inline-flex items-center gap-1.5"><span className="size-3 rounded bg-trip" /> Trip</span>
        <span className="inline-flex items-center gap-1.5"><span className="size-3 rounded bg-line" /> Done</span>
        <Pill>Drag a bar to move it, its right edge to resize, the dot after it onto another task to link</Pill>
      </div>
    </div>
  )
}
