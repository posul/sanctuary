import { orderTree } from '../../shared/tree'
import type { Task } from '../../shared/types'
import { STATUS_LABEL } from '../../shared/types'
import { fmtShort, todayIso } from '../lib/format'
import { NONE, useApp } from '../store/app'
import { Icon } from './Icon'
import { Owners, Pill } from './ui'

export function TaskRow({ task, showCategory = true, level = 1, inList = true }: { task: Task; showCategory?: boolean; level?: number; inList?: boolean }) {
  const tasks = useApp((s) => s.data?.tasks ?? NONE)
  const kids = tasks.filter((t) => t.parent_id === task.id && t.state !== 'rejected')
  const parent = !inList && task.parent_id != null ? tasks.find((t) => t.id === task.parent_id) : undefined
  const editTask = useApp((s) => s.editTask)
  const trips = useApp((s) => s.data?.trips ?? NONE)
  const areas = useApp((s) => s.data?.areas ?? NONE)
  const overdue = task.status !== 'done' && task.due_date && task.due_date < todayIso()
  const trip = trips.find((t) => t.id === task.trip_id)
  const area = areas.find((a) => a.id === task.area_id)
  return (
    <li>
      <button onClick={() => editTask(task.id)} className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 py-2.5 pr-3 text-left hover:bg-accent-soft" style={{ paddingLeft: `${0.75 + (level - 1) * 1.5}rem` }}>
        <span className={`min-w-0 flex-1 basis-60 ${task.status === 'done' ? 'text-muted line-through' : ''} ${kids.length ? 'font-semibold' : ''}`}>
          {level > 1 && <Icon name="sub" className="mr-1 inline size-4 -translate-y-px text-muted" />}
          {task.title}
          {parent && <span className="ml-2 text-note font-normal text-muted">in {parent.title}</span>}
        </span>
        <span className="flex flex-wrap items-center gap-1.5">
          {task.state === 'draft' && <Pill tone="warn">Draft</Pill>}
          {kids.length > 0 && <Pill tone="accent">{kids.filter((k) => k.status === 'done').length} of {kids.length} subtasks done</Pill>}
          {task.priority === 'must' && <Pill tone="danger">Must fix</Pill>}
          {showCategory && <Pill>{task.category}</Pill>}
          {area && <Pill>{area.name.replace(/ \(.*\)$/, '')}</Pill>}
          {trip && <Pill tone="trip">{trip.title}</Pill>}
          {task.status !== 'todo' && <Pill tone={task.status === 'done' ? 'ok' : 'accent'}>{STATUS_LABEL[task.status]}</Pill>}
          {task.due_date && <span className={`text-note ${overdue ? 'font-semibold text-danger' : 'text-muted'}`}>{overdue ? 'Overdue ' : 'Due '}{fmtShort(task.due_date)}</span>}
          <Owners ids={task.owners} />
        </span>
      </button>
    </li>
  )
}

/** A list of tasks, with subtasks indented under their parent when both are in the list. */
export function TaskList({ tasks, empty, showCategory }: { tasks: Task[]; empty: string; showCategory?: boolean }) {
  if (!tasks.length) return <p className="empty px-3 py-2">{empty}</p>
  const ids = new Set(tasks.map((t) => t.id))
  return (
    <ul className="divide-y divide-line">
      {orderTree(tasks).map(({ task, level }) => <TaskRow key={task.id} task={task} level={level} inList={task.parent_id == null || ids.has(task.parent_id)} showCategory={showCategory} />)}
    </ul>
  )
}
