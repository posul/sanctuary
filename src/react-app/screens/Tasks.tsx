import { useState } from 'react'
import { TASK_CATEGORIES, type Task } from '../../shared/types'
import { Icon } from '../components/Icon'
import { TaskList, type FoldState } from '../components/TaskRow'
import { Button, PageTitle } from '../components/ui'
import { api } from '../lib/api'
import { confirmDialog } from '../lib/confirm'
import { save, useApp } from '../store/app'

type Tab = 'review' | 'active' | 'done' | 'rejected'
type GroupBy = 'order' | 'due' | 'person' | 'category' | 'trip'

const byOrder = (a: Task, b: Task) => a.sort_order - b.sort_order || a.id - b.id
const byDue = (a: Task, b: Task) => (a.due_date ?? a.start_date ?? '9999').localeCompare(b.due_date ?? b.start_date ?? '9999') || a.id - b.id

export function Tasks() {
  const data = useApp((s) => s.data!)
  const editTask = useApp((s) => s.editTask)
  const [tab, setTab] = useState<Tab>(data.tasks.some((t) => t.state === 'draft') ? 'review' : 'active')
  const [groupBy, setGroupBy] = useState<GroupBy>('order')
  const [q, setQ] = useState('')
  const fold: FoldState = useState<Set<number>>(() => new Set())
  const [folded, setFolded] = fold
  const match = (t: Task) => !q || `${t.title} ${t.notes ?? ''}`.toLowerCase().includes(q.toLowerCase())
  const drafts = data.tasks.filter((t) => t.state === 'draft' && match(t)).sort(byOrder)
  const active = data.tasks.filter((t) => t.state === 'active' && t.status !== 'done' && match(t)).sort(groupBy === 'due' ? byDue : byOrder)
  const done = data.tasks.filter((t) => t.state === 'active' && t.status === 'done' && match(t)).sort((a, b) => (b.done_at ?? '').localeCompare(a.done_at ?? ''))
  const rejected = data.tasks.filter((t) => t.state === 'rejected' && match(t))

  const acceptAll = async () => {
    if (!(await confirmDialog(`Accept all ${drafts.length} drafts as they are? You can still edit them afterwards.`, { confirmLabel: 'Accept all' }))) return
    for (const t of drafts) await api.post(`/tasks/${t.id}/accept`)
    await save(async () => null)
  }

  const groups = (): [string, Task[]][] => {
    if (groupBy === 'order' || groupBy === 'due') return [['', active]]
    if (groupBy === 'category') return TASK_CATEGORIES.map((c) => [c, active.filter((t) => t.category === c)] as [string, Task[]]).filter(([, l]) => l.length)
    if (groupBy === 'trip')
      return [
        ...data.trips.map((tr) => [tr.title, active.filter((t) => t.trip_id === tr.id)] as [string, Task[]]),
        ['Not on a trip', active.filter((t) => !t.trip_id)] as [string, Task[]],
      ].filter(([, l]) => l.length)
    return [
      ...data.people.filter((p) => p.active).map((p) => [p.name, active.filter((t) => t.owners.includes(p.id))] as [string, Task[]]),
      ['Nobody yet', active.filter((t) => !t.owners.length)] as [string, Task[]],
    ].filter(([, l]) => l.length)
  }

  // Collapse all hides every subtask in the list on show; Expand all shows them again.
  const shown = tab === 'review' ? drafts : tab === 'active' ? active : []
  const parents = shown.filter((t) => shown.some((k) => k.parent_id === t.id)).map((t) => t.id)
  const allFolded = parents.length > 0 && parents.every((id) => folded.has(id))
  const toggleAll = () => setFolded(allFolded ? new Set() : new Set(parents))

  const tabs: [Tab, string, number][] = [
    ['review', 'To review', drafts.length],
    ['active', 'Active', active.length],
    ['done', 'Done', done.length],
    ...(rejected.length ? [['rejected', 'Rejected', rejected.length] as [Tab, string, number]] : []),
  ]

  return (
    <div>
      <PageTitle title="Tasks" sub="Drafts are reviewed before they count. Click a title to rename it; the buttons beside a task add one below or under it, move it in or out a level, or open its details. Tasks nest three levels deep. Drag a task above or below another to reorder it (its subtasks come too), or onto the middle of one to put it inside." actions={<Button variant="primary" onClick={() => editTask('new')}><Icon name="plus" className="size-4" /> Add task</Button>} />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="flex rounded-lg border border-line bg-surface p-0.5">
          {tabs.map(([k, label, n]) => (
            <button key={k} onClick={() => setTab(k)} className={`rounded-md px-3 py-1.5 text-sm ${tab === k ? 'bg-accent-soft font-semibold text-accent' : 'text-muted'}`}>
              {label} <span className="text-label">{n}</span>
            </button>
          ))}
        </div>
        <input className="field max-w-60" placeholder="Search tasks" value={q} onChange={(e) => setQ(e.target.value)} />
        {tab === 'active' && (
          <select className="field max-w-48" value={groupBy} onChange={(e) => setGroupBy(e.target.value as GroupBy)}>
            <option value="order">In my order</option>
            <option value="due">By due date</option>
            <option value="person">By person</option>
            <option value="category">By category</option>
            <option value="trip">By trip</option>
          </select>
        )}
        {parents.length > 0 && (
          <Button onClick={toggleAll}>
            <Icon name="chevron" className={`size-4 ${allFolded ? '' : 'rotate-90'}`} /> {allFolded ? 'Expand all' : 'Collapse all'}
          </Button>
        )}
        {tab === 'review' && drafts.length > 1 && <Button onClick={acceptAll}>Accept all</Button>}
      </div>
      {tab === 'review' && (
        <div className="card">
          <p className="border-b border-line px-3 py-2 text-sm text-muted">Open a draft's details to check it, set owners and dates, then Accept or Delete. Tasks you add here start as drafts.</p>
          <TaskList tasks={drafts} empty="No drafts waiting." manage draft addRow reorder={!q} fold={fold} />
        </div>
      )}
      {tab === 'active' && (
        <div className="space-y-4">
          {groups().map(([label, list]) => (
            <section key={label} className="card">
              {label && <h2 className="border-b border-line px-3 py-2 text-lg font-semibold">{label}</h2>}
              <TaskList tasks={list} empty="No active tasks." showCategory={groupBy !== 'category'} manage addRow={groupBy === 'order'} reorder={groupBy === 'order' && !q} fold={fold} />
            </section>
          ))}
          {!active.length && groupBy !== 'order' && groupBy !== 'due' && <p className="empty">No active tasks. Accept some drafts or add one.</p>}
        </div>
      )}
      {tab === 'done' && <div className="card"><TaskList tasks={done} empty="Nothing done yet." /></div>}
      {tab === 'rejected' && <div className="card"><TaskList tasks={rejected} empty="Nothing rejected." /></div>}
    </div>
  )
}
