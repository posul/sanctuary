import type { Task } from '../../shared/types'
import { STATUS_LABEL } from '../../shared/types'
import { fmtShort, todayIso } from '../lib/format'
import { NONE, useApp } from '../store/app'
import { Owners, Pill } from './ui'

export function TaskRow({ task, showCategory = true }: { task: Task; showCategory?: boolean }) {
  const editTask = useApp((s) => s.editTask)
  const trips = useApp((s) => s.data?.trips ?? NONE)
  const areas = useApp((s) => s.data?.areas ?? NONE)
  const overdue = task.status !== 'done' && task.due_date && task.due_date < todayIso()
  const trip = trips.find((t) => t.id === task.trip_id)
  const area = areas.find((a) => a.id === task.area_id)
  return (
    <li>
      <button onClick={() => editTask(task.id)} className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2.5 text-left hover:bg-accent-soft">
        <span className={`min-w-0 flex-1 basis-60 ${task.status === 'done' ? 'text-muted line-through' : ''}`}>{task.title}</span>
        <span className="flex flex-wrap items-center gap-1.5">
          {task.state === 'draft' && <Pill tone="warn">Draft</Pill>}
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

export function TaskList({ tasks, empty, showCategory }: { tasks: Task[]; empty: string; showCategory?: boolean }) {
  if (!tasks.length) return <p className="empty px-3 py-2">{empty}</p>
  return <ul className="divide-y divide-line">{tasks.map((t) => <TaskRow key={t.id} task={t} showCategory={showCategory} />)}</ul>
}
