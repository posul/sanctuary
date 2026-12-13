// Task rows and lists. With `manage` (the Tasks page) the list is an outline you edit in place:
// click a title to rename it, add a task below or under another (Enter keeps adding), fold and
// unfold, indent or outdent, or drag a task onto another to put it inside (on the Mac). The side
// panel (details button, or the pills) is for everything else. The same three-level rules as the
// task panel apply (shared/tree.ts).
import { Fragment, useRef, useState, type KeyboardEvent } from 'react'
import { orderTree, parentProblem } from '../../shared/tree'
import type { Task } from '../../shared/types'
import { STATUS_LABEL } from '../../shared/types'
import { api } from '../lib/api'
import { fmtShort, todayIso } from '../lib/format'
import { NONE, save, useApp } from '../store/app'
import { LEVEL_SHADE } from '../lib/levels'
import { Icon } from './Icon'
import { Owners, Pill } from './ui'

interface Manage {
  folded: boolean
  onFold: () => void
  canIndent: boolean
  canOutdent: boolean
  canAddSub: boolean
  onIndent: () => void
  onOutdent: () => void
  onAddSub: () => void
  onAddBelow: () => void
  onDragStart: () => void
  onDropInto: () => void
  dropOk: boolean
}

export function TaskRow({ task, showCategory = true, level = 1, inList = true, manage }: { task: Task; showCategory?: boolean; level?: number; inList?: boolean; manage?: Manage }) {
  const tasks = useApp((s) => s.data?.tasks ?? NONE)
  const kids = tasks.filter((t) => t.parent_id === task.id && t.state !== 'rejected')
  const parent = !inList && task.parent_id != null ? tasks.find((t) => t.id === task.parent_id) : undefined
  const editTask = useApp((s) => s.editTask)
  const trips = useApp((s) => s.data?.trips ?? NONE)
  const areas = useApp((s) => s.data?.areas ?? NONE)
  const [over, setOver] = useState(false)
  const [editing, setEditing] = useState(false)
  const overdue = task.status !== 'done' && task.due_date && task.due_date < todayIso()
  const trip = trips.find((t) => t.id === task.trip_id)
  const area = areas.find((a) => a.id === task.area_id)
  const indentRem = 0.75 + (level - 1) * 1.5
  const meta = (
    <>
      {task.state === 'draft' && <Pill tone="warn">Draft</Pill>}
      {!!task.milestone && <Pill>Milestone</Pill>}
      {kids.length > 0 && <Pill tone="accent">{kids.filter((k) => k.status === 'done').length} of {kids.length} subtasks done</Pill>}
      {task.priority === 'must' && <Pill tone="danger">Must fix</Pill>}
      {showCategory && <Pill>{task.category}</Pill>}
      {area && <Pill>{area.name.replace(/ \(.*\)$/, '')}</Pill>}
      {trip && <Pill tone="trip">{trip.title}</Pill>}
      {task.status !== 'todo' && <Pill tone={task.status === 'done' ? 'ok' : task.status === 'blocked' ? 'danger' : 'accent'}>{STATUS_LABEL[task.status]}</Pill>}
      {task.due_date && <span className={`text-note ${overdue ? 'font-semibold text-danger' : 'text-muted'}`}>{overdue ? 'Overdue ' : 'Due '}{fmtShort(task.due_date)}</span>}
      <Owners ids={task.owners} />
    </>
  )
  const tool = 'rounded p-1 text-muted hover:bg-accent-soft hover:text-ink disabled:opacity-30 disabled:hover:bg-transparent'
  return (
    <li
      className={`group flex items-stretch ${over ? 'bg-accent-soft ring-2 ring-accent ring-inset' : inList ? (LEVEL_SHADE[level] ?? '') : ''}`}
      draggable={!!manage && !editing}
      onDragStart={(e) => {
        if (!manage) return
        e.dataTransfer.effectAllowed = 'move'
        e.dataTransfer.setData('text/plain', String(task.id))
        manage.onDragStart()
      }}
      onDragOver={(e) => {
        if (!manage?.dropOk) return
        e.preventDefault()
        setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault()
        setOver(false)
        manage?.onDropInto()
      }}
    >
      <span className="flex shrink-0 items-center" style={{ paddingLeft: `${indentRem - (manage ? 0.5 : 0)}rem` }}>
        {manage && (kids.length > 0 ? (
          <button className={tool} onClick={manage.onFold} aria-label={manage.folded ? 'Show subtasks' : 'Hide subtasks'} title={manage.folded ? 'Show subtasks' : 'Hide subtasks'}>
            <Icon name="chevron" className={`size-4 transition-transform ${manage.folded ? '' : 'rotate-90'}`} />
          </button>
        ) : <span className="w-6" />)}
      </span>
      {manage ? (
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1 py-1.5 pr-1 pl-1">
          <span className={`min-w-0 flex-1 basis-60 ${task.status === 'done' ? 'text-muted line-through' : ''} ${kids.length ? 'font-semibold' : ''}`}>
            {editing ? (
              <TitleInput initial={task.title} onDone={(title) => {
                setEditing(false)
                if (title && title !== task.title) void save((force) => api.patch(`/tasks/${task.id}`, { title, version: task.version, force }))
              }} />
            ) : (
              <button className="w-full cursor-text rounded px-1 py-1 text-left hover:bg-accent-soft" onClick={() => setEditing(true)} title="Click to rename">
                {task.title}
              </button>
            )}
          </span>
          <button onClick={() => editTask(task.id)} className="flex flex-wrap items-center gap-1.5 rounded px-1 py-1 hover:bg-accent-soft" title="Open details">
            {meta}
          </button>
        </div>
      ) : (
        <button onClick={() => editTask(task.id)} className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1 py-2.5 pr-3 pl-1 text-left hover:bg-accent-soft">
          <span className={`min-w-0 flex-1 basis-60 ${task.status === 'done' ? 'text-muted line-through' : ''} ${kids.length ? 'font-semibold' : ''}`}>
            {level > 1 && <Icon name="sub" className="mr-1 inline size-4 -translate-y-px text-muted" />}
            {task.title}
            {parent && <span className="ml-2 text-note font-normal text-muted">in {parent.title}</span>}
          </span>
          <span className="flex flex-wrap items-center gap-1.5">{meta}</span>
        </button>
      )}
      {manage && (
        <span className="flex shrink-0 items-center gap-0.5 pr-2 desk:opacity-0 desk:group-focus-within:opacity-100 desk:group-hover:opacity-100">
          <button className={tool} disabled={!manage.canOutdent} onClick={manage.onOutdent} title="Move out a level" aria-label="Move out a level"><Icon name="outdent" className="size-4" /></button>
          <button className={tool} disabled={!manage.canIndent} onClick={manage.onIndent} title="Make it a subtask of the task above" aria-label="Make it a subtask of the task above"><Icon name="indent" className="size-4" /></button>
          <button className={tool} onClick={manage.onAddBelow} title="Add a task below" aria-label="Add a task below"><Icon name="addBelow" className="size-4" /></button>
          <button className={tool} disabled={!manage.canAddSub} onClick={manage.onAddSub} title="Add a subtask" aria-label="Add a subtask"><Icon name="addSub" className="size-4" /></button>
          <button className={tool} onClick={() => editTask(task.id)} title="Open details" aria-label="Open details"><Icon name="details" className="size-4" /></button>
        </span>
      )}
    </li>
  )
}

// Text in the inline inputs lines up with the titles around them (.field's own padding is wider).
const TIGHT = { paddingLeft: 'calc(0.25rem - 1px)', paddingRight: '0.25rem' }

const keys = (e: KeyboardEvent<HTMLInputElement>, done: (v: string | null) => void) => {
  if (e.key === 'Enter') { e.preventDefault(); done(e.currentTarget.value.trim()) }
  if (e.key === 'Escape') { e.preventDefault(); done(null) }
}

/** Rename in place: Enter or leaving the field saves, Escape cancels. */
function TitleInput({ initial, onDone }: { initial: string; onDone: (title: string | null) => void }) {
  const finished = useRef(false)
  const finish = (v: string | null) => { if (!finished.current) { finished.current = true; onDone(v) } }
  return (
    <input
      autoFocus
      className="field py-1"
      style={TIGHT}
      defaultValue={initial}
      maxLength={200}
      aria-label="Task title"
      onKeyDown={(e) => keys(e, finish)}
      onBlur={(e) => finish(e.currentTarget.value.trim())}
    />
  )
}

/** A new task typed straight into the list. Enter adds it and leaves the row open for the next one. */
function NewRow({ level, onAdd, onClose }: { level: number; onAdd: (title: string) => Promise<void>; onClose: () => void }) {
  const [busy, setBusy] = useState(false)
  return (
    <li className={`flex items-center py-1.5 pr-3 ${LEVEL_SHADE[level] ?? ''}`} style={{ paddingLeft: `${0.75 + (level - 1) * 1.5 - 0.5}rem` }}>
      <span className="flex w-6 shrink-0 justify-center"><Icon name="plus" className="size-4 text-muted" /></span>
      <input
        autoFocus
        className="field ml-1 py-1"
        style={TIGHT}
        placeholder="New task, then Enter (Escape to stop)"
        maxLength={200}
        disabled={busy}
        aria-label="New task title"
        onKeyDown={(e) => keys(e, async (v) => {
          if (v === null) return onClose()
          if (!v) return
          const input = e.currentTarget
          setBusy(true)
          await onAdd(v)
          setBusy(false)
          input.value = ''
          setTimeout(() => input.focus(), 0)
        })}
        onBlur={(e) => { if (!e.currentTarget.value.trim() && !busy) onClose() }}
      />
    </li>
  )
}

/**
 * A list of tasks, with subtasks indented under their parent when both are in the list.
 * `manage` turns on the outline tools (Tasks page).
 */
export function TaskList({ tasks, empty, showCategory, manage = false, draft = false, addRow = false }: { tasks: Task[]; empty: string; showCategory?: boolean; manage?: boolean; draft?: boolean; addRow?: boolean }) {
  const all = useApp((s) => s.data?.tasks ?? NONE)
  const [folded, setFolded] = useState<Set<number>>(() => new Set())
  const [dragging, setDragging] = useState<number | null>(null)
  // Where a new task is being typed: after which row, inside which parent, at what level.
  const [adding, setAdding] = useState<{ after: number | null; parent: Task | null; level: number } | null>(null)
  const add = async (title: string) => {
    if (!adding) return
    const p = adding.parent
    const body = { title, draft, parent_id: p?.id ?? null, ...(p ? { category: p.category, area_id: p.area_id, trip_id: p.trip_id } : {}) }
    const made = await save(() => api.post<Task>('/tasks', body))
    // Keep working down: the next new row goes under the task just added.
    if (made?.id) setAdding((a) => (a ? { ...a, after: made.id } : a))
  }
  const bottomRow = manage && addRow && (adding?.after === null
    ? <ul><NewRow level={1} onAdd={add} onClose={() => setAdding(null)} /></ul>
    : (
      <button className="flex w-full items-center gap-2 border-t border-line px-3 py-2 text-left text-sm text-muted hover:bg-accent-soft hover:text-ink" onClick={() => setAdding({ after: null, parent: null, level: 1 })}>
        <Icon name="plus" className="size-4" /> Add a task
      </button>
    ))
  if (!tasks.length) return <><p className="empty px-3 py-2">{empty}</p>{bottomRow}</>
  const ids = new Set(tasks.map((t) => t.id))
  const order = orderTree(tasks)
  // Rows under a folded task are hidden.
  const hidden = new Set<number>()
  for (const { task } of order) if (task.parent_id != null && (folded.has(task.parent_id) || hidden.has(task.parent_id))) hidden.add(task.id)
  const visible = order.filter(({ task }) => !hidden.has(task.id))

  const move = (task: Task, parentId: number | null) => {
    const problem = parentProblem(task.id, parentId, all)
    if (problem) return useApp.getState().say(problem)
    void save((force) => api.patch(`/tasks/${task.id}`, { parent_id: parentId, version: task.version, force }))
  }
  const fold = (id: number) => setFolded((f) => { const n = new Set(f); if (n.has(id)) n.delete(id); else n.add(id); return n })
  const dragged = dragging != null ? all.find((t) => t.id === dragging) : undefined

  return (
    <>
      {manage && dragged?.parent_id != null && (
        <div
          className="border-b border-dashed border-accent bg-accent-soft/50 px-3 py-2 text-center text-sm text-accent"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => { e.preventDefault(); setDragging(null); move(dragged, null) }}
        >
          Drop here to make it a top-level task
        </div>
      )}
      <ul className="divide-y divide-line" onDragEnd={() => setDragging(null)}>
        {visible.map(({ task, level }, i) => {
          const inList = task.parent_id == null || ids.has(task.parent_id)
          // The task above at the same level, under the same parent: indenting puts this task inside it.
          const above = visible.slice(0, i).reverse().find((v) => v.level <= level)
          const sibling = above && above.level === level && above.task.parent_id === task.parent_id ? above.task : undefined
          const m: Manage | undefined = manage
            ? {
                folded: folded.has(task.id),
                onFold: () => fold(task.id),
                canIndent: !!sibling && !parentProblem(task.id, sibling.id, all),
                canOutdent: task.parent_id != null,
                canAddSub: level < 3 && !parentProblem(null, task.id, all),
                onIndent: () => sibling && move(task, sibling.id),
                onOutdent: () => move(task, all.find((t) => t.id === task.parent_id)?.parent_id ?? null),
                onAddSub: () => {
                  setFolded((f) => { const n = new Set(f); n.delete(task.id); return n })
                  setAdding({ after: task.id, parent: task, level: level + 1 })
                },
                onAddBelow: () => {
                  // Below the task and everything under it, at the same level.
                  let last = i
                  while (last + 1 < visible.length && visible[last + 1].level > level) last++
                  setAdding({ after: visible[last].task.id, parent: all.find((t) => t.id === task.parent_id) ?? null, level })
                },
                onDragStart: () => setDragging(task.id),
                onDropInto: () => { if (dragged) { setDragging(null); move(dragged, task.id) } },
                dropOk: !!dragged && dragged.id !== task.id && dragged.parent_id !== task.id && !parentProblem(dragged.id, task.id, all),
              }
            : undefined
          return (
            <Fragment key={task.id}>
              <TaskRow task={task} level={level} inList={inList} showCategory={showCategory} manage={m} />
              {adding && adding.after === task.id && <NewRow level={adding.level} onAdd={add} onClose={() => setAdding(null)} />}
            </Fragment>
          )
        })}
      </ul>
      {bottomRow}
    </>
  )
}
