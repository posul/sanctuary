// Add or edit a task, from any task view (list, Gantt, Home, a room or a trip).
import { useMemo, useState } from 'react'
import { STATUS_LABEL, TASK_CATEGORIES, type Task, type TaskStatus } from '../../shared/types'
import { levelOf, MAX_LEVELS, orderTree, parentProblem } from '../../shared/tree'
import { api } from '../lib/api'
import { confirmDialog } from '../lib/confirm'
import { money } from '../lib/format'
import { save, useApp } from '../store/app'
import { Icon } from './Icon'
import { Photos } from './Photos'
import { Button, EditedBy, Field, Panel, PeoplePicker, Pill } from './ui'
import { DateInput } from './DateInput'
import { addDays, followOn } from '../../shared/dates'

type Form = Pick<Task, 'title' | 'notes' | 'status' | 'category' | 'priority' | 'area_id' | 'trip_id' | 'parent_id' | 'milestone' | 'start_date' | 'due_date' | 'duration_days' | 'owners' | 'depends_on' | 'contacts'>

const blank: Form = { title: '', notes: '', status: 'todo', category: 'Other', priority: null, area_id: null, trip_id: null, parent_id: null, milestone: 0, start_date: null, due_date: null, duration_days: 1, owners: [], depends_on: [], contacts: [] }

export function TaskPanel() {
  const { openTask, editTask, newTaskDefaults } = useApp()
  const data = useApp((s) => s.data!)
  const task = typeof openTask === 'number' ? data.tasks.find((t) => t.id === openTask) : undefined
  const [form, setForm] = useState<Form>(() => (task ? { ...task } : { ...blank, ...(newTaskDefaults as Partial<Form>) }))
  const [busy, setBusy] = useState(false)
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }))
  const close = () => editTask(null)
  const costs = task ? data.costs.filter((c) => c.task_id === task.id) : []
  const others = useMemo(() => data.tasks.filter((t) => t.id !== task?.id && t.state !== 'rejected'), [data.tasks, task])
  // Tasks this one could sit under without a loop or going past three levels.
  const parents = useMemo(() => others.filter((t) => !parentProblem(task?.id ?? null, t.id, data.tasks)), [others, task, data.tasks])
  const kids = task ? data.tasks.filter((t) => t.parent_id === task.id && t.state !== 'rejected') : []
  const canHaveKids = !!task && levelOf(task.id, data.tasks) < MAX_LEVELS

  if (openTask !== 'new' && !task) return null

  const submit = async (draft = false) => {
    if (!form.title.trim()) return useApp.getState().say('Give the task a title.')
    setBusy(true)
    const body = { ...form }
    const ok = task
      ? await save((force) => api.patch(`/tasks/${task.id}`, { ...body, version: task.version, force }))
      : await save(() => api.post('/tasks', { ...body, draft }))
    setBusy(false)
    if (ok) close()
  }
  const state = async (path: 'accept' | 'reject' | 'to-draft') => {
    if (!task) return
    // Accept saves any edits first, so reviewing and fixing a draft is one step.
    if (path === 'accept') {
      const ok = await save((force) => api.patch(`/tasks/${task.id}`, { ...form, version: task.version, force }))
      if (!ok) return
    }
    await save(() => api.post(`/tasks/${task.id}/${path}`))
    close()
  }
  const remove = async () => {
    const note = kids.length ? ` Its ${kids.length} subtask${kids.length === 1 ? '' : 's'} will move up a level.` : ''
    if (!task || !(await confirmDialog(`Delete "${task.title}"? This can't be undone.${note}`, { confirmLabel: 'Delete', danger: true }))) return
    await save(() => api.del(`/tasks/${task.id}`))
    close()
  }

  const footer = task ? (
    <>
      {task.state === 'draft' ? (
        <>
          <Button variant="primary" onClick={() => state('accept')} disabled={busy}>Accept</Button>
          <Button onClick={() => submit()} disabled={busy}>Save draft</Button>
          <Button variant="danger" onClick={() => state('reject')} disabled={busy}>Reject</Button>
        </>
      ) : task.state === 'rejected' ? (
        <Button onClick={() => state('to-draft')}>Back to drafts</Button>
      ) : (
        <Button variant="primary" onClick={() => submit()} disabled={busy}>Save</Button>
      )}
      <span className="flex-1" />
      <Button variant="quiet" onClick={remove}>Delete</Button>
    </>
  ) : (
    <>
      <Button variant="primary" onClick={() => submit(false)} disabled={busy}>Add task</Button>
      <Button onClick={() => submit(true)} disabled={busy}>Save as draft</Button>
    </>
  )

  return (
    <Panel title={task ? (task.state === 'draft' ? 'Review draft' : 'Task') : 'New task'} onClose={close} footer={footer}>
      {task?.state === 'draft' && (
        <p className="rounded-lg bg-warn-soft px-3 py-2 text-sm text-warn">
          Draft{task.source === 'claude' ? ' from Claude' : task.source === 'tracker' ? ' from the old tracker' : task.source === 'checklist' ? ' from the NSW standards checklist' : ''}. Check it, then Accept to put it on the plan.
        </p>
      )}
      {task?.state === 'rejected' && <p className="rounded-lg bg-line/60 px-3 py-2 text-sm text-muted">Rejected. It is kept here in case you change your mind.</p>}
      <Field label="Task">
        <input className="field text-lg font-semibold" value={form.title} onChange={(e) => set('title', e.target.value)} autoFocus={!task} />
      </Field>
      <Field label="Part of">
        <select className="field" value={form.parent_id ?? ''} onChange={(e) => set('parent_id', e.target.value ? Number(e.target.value) : null)}>
          <option value="">Nothing (a top-level task)</option>
          {orderTree(parents).map(({ task: t, level }) => (
            <option key={t.id} value={t.id}>{'\u2003'.repeat(level - 1)}{t.title}</option>
          ))}
        </select>
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Status">
          <select className="field" value={form.status} onChange={(e) => set('status', e.target.value as TaskStatus)}>
            {Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </Field>
        <Field label="Category">
          <select className="field" value={form.category} onChange={(e) => set('category', e.target.value)}>
            {TASK_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </Field>
      </div>
      <Field label="Owners">
        <PeoplePicker value={form.owners} onChange={(v) => set('owners', v)} />
      </Field>
      {form.milestone ? (
        <Field label="Date">
          <DateInput className="field max-w-xs" value={form.due_date} onChange={(v) => setForm((f) => ({ ...f, due_date: v || null, start_date: v || null, duration_days: 1 }))} />
        </Field>
      ) : (
        <div className="grid grid-cols-3 gap-3">
          <Field label="Start">
            <DateInput value={form.start_date} onChange={(v) => setForm((f) => ({ ...f, start_date: v || null, due_date: v ? followOn(v, f.due_date, f.duration_days) : f.due_date }))} />
          </Field>
          <Field label="Due">
            <DateInput value={form.due_date} after={form.start_date ? addDays(form.start_date, Math.max(1, form.duration_days) - 1) : null} onChange={(v) => set('due_date', v || null)} />
          </Field>
          <Field label="Days of work">
            <input type="number" min={1} max={365} className="field" value={form.duration_days} onChange={(e) => set('duration_days', Math.max(1, Number(e.target.value) || 1))} />
          </Field>
        </div>
      )}
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={!!form.milestone} onChange={(e) => setForm((f) => ({ ...f, milestone: e.target.checked ? 1 : 0, ...(e.target.checked ? { start_date: f.due_date, duration_days: 1 } : {}) }))} />
        Milestone: a moment, such as "Listed" or "Keys handed over", shown as a diamond
      </label>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Room or place">
          <select className="field" value={form.area_id ?? ''} onChange={(e) => set('area_id', e.target.value ? Number(e.target.value) : null)}>
            <option value="">None</option>
            {data.areas.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </Field>
        <Field label="Trip">
          <select className="field" value={form.trip_id ?? ''} onChange={(e) => set('trip_id', e.target.value ? Number(e.target.value) : null)}>
            <option value="">Not on a trip</option>
            {data.trips.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
          </select>
        </Field>
      </div>
      {form.category === 'Repairs' && (
        <Field label="Priority">
          <select className="field" value={form.priority ?? ''} onChange={(e) => set('priority', (e.target.value || null) as Form['priority'])}>
            <option value="">Not set</option>
            <option value="must">Must do before listing</option>
            <option value="nice">Nice to have</option>
          </select>
        </Field>
      )}
      {task && (canHaveKids || kids.length > 0) && (
        <section className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="section-label">Subtasks</span>
            {canHaveKids && (
              <Button size="sm" onClick={() => editTask('new', { parent_id: task.id, category: task.category, area_id: task.area_id, trip_id: task.trip_id })}>
                <Icon name="plus" className="size-4" /> Add subtask
              </Button>
            )}
          </div>
          {kids.length ? (
            <ul className="divide-y divide-line rounded-lg border border-line">
              {kids.map((k) => (
                <li key={k.id}>
                  <button type="button" className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-accent-soft" onClick={() => editTask(k.id)}>
                    {k.status === 'done' ? <Icon name="check" className="size-4 text-ok" /> : <Icon name="sub" className="size-4 text-muted" />}
                    <span className={`flex-1 ${k.status === 'done' ? 'text-muted line-through' : ''}`}>{k.title}</span>
                    {k.state === 'draft' && <Pill tone="warn">Draft</Pill>}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="empty">No subtasks. Break this task into steps if it helps; on the Gantt it then spans them.</p>
          )}
        </section>
      )}
      <Field label="Waits for (must finish first)">
        <MultiSelect options={others.map((t) => ({ id: t.id, label: t.title }))} value={form.depends_on} onChange={(v) => set('depends_on', v)} placeholder="Add a task this one waits for…" />
      </Field>
      <Field label="Contacts (trades, agents…)">
        <MultiSelect options={data.contacts.map((c) => ({ id: c.id, label: c.organisation ? `${c.name} (${c.organisation})` : c.name }))} value={form.contacts} onChange={(v) => set('contacts', v)} placeholder="Add a contact…" />
      </Field>
      <Field label="Notes">
        <textarea className="field min-h-28" value={form.notes ?? ''} onChange={(e) => set('notes', e.target.value)} />
      </Field>
      {task && <Photos taskId={task.id} />}
      {task && (
        <section className="space-y-1">
          <span className="section-label">Costs</span>
          {costs.length ? (
            <ul className="text-sm">
              {costs.map((c) => <li key={c.id} className="flex justify-between"><span>{c.title}</span><span>{money(c.amount_cents)}</span></li>)}
            </ul>
          ) : (
            <p className="empty">No costs linked. Add one on the Costs page.</p>
          )}
        </section>
      )}
      {task && (
        <div className="space-y-0.5">
          <EditedBy by={task.last_edited_by} at={task.last_edited_at} of={{ type: 'task', id: task.id }} />
          {task.state === 'active' && task.accepted_at && <p className="text-label text-muted">Accepted {new Date(task.accepted_at).toLocaleDateString('en-AU')}</p>}
          <Pill>#{task.id}</Pill>
        </div>
      )}
    </Panel>
  )
}

function MultiSelect({ options, value, onChange, placeholder }: { options: { id: number; label: string }[]; value: number[]; onChange: (v: number[]) => void; placeholder: string }) {
  return (
    <div className="space-y-1.5">
      {value.length > 0 && (
        <ul className="flex flex-wrap gap-1.5">
          {value.map((id) => (
            <li key={id} className="inline-flex items-center gap-1 rounded-full bg-accent-soft py-0.5 pr-1 pl-2.5 text-sm">
              {options.find((o) => o.id === id)?.label ?? `#${id}`}
              <button type="button" className="rounded-full px-1 text-muted hover:text-ink" onClick={() => onChange(value.filter((v) => v !== id))} aria-label="Remove"><Icon name="close" className="size-3.5" /></button>
            </li>
          ))}
        </ul>
      )}
      <select className="field" value="" onChange={(e) => e.target.value && onChange([...value, Number(e.target.value)])}>
        <option value="">{placeholder}</option>
        {options.filter((o) => !value.includes(o.id)).map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
      </select>
    </div>
  )
}
