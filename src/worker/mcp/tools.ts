// Claude connector tools. Read tools are always listed; write tools only for connections allowed to
// change things (server.ts). Every write goes through the same db helpers as the app and is logged.
import { todayIso } from '../../shared/today'
import { lastFinish } from '../../shared/schedule'
import { scheduleTree } from '../../shared/tree'
import { DECISION_STATUS_LABEL, REPAID_LABEL, STATUS_LABEL, TASK_CATEGORIES, TAX_CATEGORIES, CLAUDE_ID, type Task } from '../../shared/types'
import { loadAll, loadTask, loadTasks } from '../db/load'
import { insertStmt, getRow } from '../db/rows'
import { createTask, updateTask } from '../db/tasks'
import { clean } from '../db/validate'
import { contactRules } from '../db/contacts'

export interface ToolContext {
  db: D1Database
  personId: number | null
  personName: string | null
  clientName: string | null
}

export interface ToolDef {
  name: string
  title: string
  description: string
  inputSchema: Record<string, unknown>
  write?: boolean
  run: (args: Record<string, unknown>, ctx: ToolContext) => Promise<unknown>
}

const obj = (properties: Record<string, unknown>, required: string[] = []) => ({ type: 'object', properties, required, additionalProperties: false })
const str = (description: string) => ({ type: 'string', description })
const int = (description: string) => ({ type: 'integer', description })
const ids = (description: string) => ({ type: 'array', items: { type: 'integer' }, description })

async function log(ctx: ToolContext, tool: string, type: string, id: number | null, before: unknown, after: unknown) {
  await ctx.db
    .prepare('INSERT INTO mcp_writes (tool, target_type, target_id, before_json, after_json, connected_by, client_name) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .bind(tool, type, id, before === null ? null : JSON.stringify(before), after === null ? null : JSON.stringify(after), ctx.personId, ctx.clientName)
    .run()
}

function taskView(t: Task, names: Map<number, string>) {
  return {
    id: t.id,
    title: t.title,
    state: t.state,
    status: STATUS_LABEL[t.status],
    category: t.category,
    priority: t.priority,
    owners: t.owners.map((o) => names.get(o) ?? `#${o}`),
    start_date: t.start_date,
    due_date: t.due_date,
    duration_days: t.duration_days,
    depends_on: t.depends_on,
    parent_id: t.parent_id,
    milestone: !!t.milestone,
    area_id: t.area_id,
    trip_id: t.trip_id,
    notes: t.notes,
    last_edited_at: t.last_edited_at,
    version: t.version,
  }
}

export const READ_TOOLS: ToolDef[] = [
  {
    name: 'get_overview',
    title: 'Overview',
    description:
      'Start here. The property, whether it will be sold or rented (outcome: undecided, sale or rent; the prep is the same either way), the target date to be ready by (listing or lease start, if set), people, counts of drafts waiting for review, tasks due in the next 14 days and overdue, the critical path, upcoming trips, and money owed for reimbursement.',
    inputSchema: obj({}),
    run: async (_a, ctx) => {
      const all = await loadAll(ctx.db)
      const names = new Map(all.people.map((p) => [p.id, p.name]))
      const today = todayIso()
      const active = all.tasks.filter((t) => t.state === 'active')
      const open = active.filter((t) => t.status !== 'done')
      const sch = scheduleTree(active.map((t) => ({ ...t, done: t.status === 'done' })), { today, target: all.project.target_date })
      const soon = new Date(Date.now() + 14 * 86_400_000).toISOString().slice(0, 10)
      const unreimbursed = all.costs.filter((c) => c.repaid_by !== 'shared' && !c.reimbursed_on)
      return {
        project: { name: all.project.name, address: all.project.address, outcome: all.project.outcome, target_date: all.project.target_date },
        today,
        people: all.people.filter((p) => p.active).map((p) => ({ id: p.id, name: p.name })),
        drafts_waiting: all.tasks.filter((t) => t.state === 'draft').length,
        active_tasks: active.length,
        done_tasks: active.length - open.length,
        overdue: open.filter((t) => t.due_date && t.due_date < today).map((t) => taskView(t, names)),
        due_next_14_days: open.filter((t) => t.due_date && t.due_date >= today && t.due_date <= soon).map((t) => taskView(t, names)),
        critical_path: sch.criticalIds.map((id) => ({ id, title: active.find((t) => t.id === id)?.title, ...sch.tasks.get(id) })),
        planned_end: lastFinish(sch),
        upcoming_trips: all.trips.filter((t) => t.end_date >= today).map((t) => ({ ...t, people: t.people.map((p) => names.get(p)) })),
        costs_awaiting_reimbursement_aud: unreimbursed.reduce((s, c) => s + c.amount_cents, 0) / 100,
      }
    },
  },
  {
    name: 'list_tasks',
    title: 'List tasks',
    description: 'Tasks with owners, dates and dependencies. Filter by state (draft, active, rejected; default active), category, owner name, trip_id or area_id.',
    inputSchema: obj({
      state: { type: 'string', enum: ['draft', 'active', 'rejected', 'all'] },
      category: { type: 'string', enum: [...TASK_CATEGORIES] },
      owner: str('A person’s name'),
      trip_id: int('Trip id'),
      area_id: int('Room or place id'),
    }),
    run: async (a, ctx) => {
      const all = await loadAll(ctx.db)
      const names = new Map(all.people.map((p) => [p.id, p.name]))
      const state = (a.state as string) ?? 'active'
      const owner = all.people.find((p) => p.name.toLowerCase() === String(a.owner ?? '').toLowerCase())
      return all.tasks
        .filter((t) => state === 'all' || t.state === state)
        .filter((t) => !a.category || t.category === a.category)
        .filter((t) => !a.owner || (owner && t.owners.includes(owner.id)))
        .filter((t) => a.trip_id === undefined || t.trip_id === a.trip_id)
        .filter((t) => a.area_id === undefined || t.area_id === a.area_id)
        .map((t) => taskView(t, names))
    },
  },
  {
    name: 'get_gantt',
    title: 'Gantt schedule',
    description: 'The planned start and finish of every active task, its slack in days, whether it is on the critical path, and dependency conflicts.',
    inputSchema: obj({}),
    run: async (_a, ctx) => {
      const [tasks, project] = await Promise.all([loadTasks(ctx.db, "state = 'active'"), ctx.db.prepare('SELECT target_date, outcome FROM project WHERE id = 1').first<{ target_date: string | null; outcome: string }>()])
      const sch = scheduleTree(tasks.map((t) => ({ ...t, done: t.status === 'done' })), { today: todayIso(), target: project?.target_date })
      return {
        planned_end: lastFinish(sch),
        target_date: project?.target_date ?? null,
        outcome: project?.outcome ?? 'undecided',
        dependency_loops: sch.cycle,
        tasks: tasks.map((t) => ({ id: t.id, title: t.title, status: STATUS_LABEL[t.status], depends_on: t.depends_on, parent_id: t.parent_id, has_subtasks: sch.summaries.has(t.id), ...sch.tasks.get(t.id) })),
      }
    },
  },
  {
    name: 'list_house',
    title: 'Rooms and places',
    description: 'Each room or place with its clear-out decision, status, notes, special items (what happens to each: keep, sell, donate, dump or a family member takes it), photo count and open repair tasks.',
    inputSchema: obj({}),
    run: async (_a, ctx) => {
      const all = await loadAll(ctx.db)
      return all.areas.map((a) => ({
        ...a,
        items: all.items.filter((i) => i.area_id === a.id).map((i) => ({ id: i.id, name: i.name, outcome: i.outcome, taker: all.people.find((p) => p.id === i.taker_id)?.name ?? null, done: !!i.done, notes: i.notes })),
        photos: all.photos.filter((p) => p.area_id === a.id).map((p) => ({ id: p.id, note: p.note })),
        open_tasks: all.tasks.filter((t) => t.area_id === a.id && t.state === 'active' && t.status !== 'done').map((t) => ({ id: t.id, title: t.title, category: t.category })),
      }))
    },
  },
  {
    name: 'list_trips',
    title: 'Trips',
    description: 'Tamworth trips with dates, who is going and the tasks planned for each.',
    inputSchema: obj({}),
    run: async (_a, ctx) => {
      const all = await loadAll(ctx.db)
      const names = new Map(all.people.map((p) => [p.id, p.name]))
      return all.trips.map((t) => ({
        ...t,
        people: t.people.map((p) => names.get(p)),
        tasks: all.tasks.filter((k) => k.trip_id === t.id && k.state === 'active').map((k) => ({ id: k.id, title: k.title, status: STATUS_LABEL[k.status] })),
      }))
    },
  },
  {
    name: 'list_costs',
    title: 'Costs',
    description: 'Every cost with who paid, how it is repaid, whether reimbursed, and tax category, plus totals by person, repayment and tax category (AUD).',
    inputSchema: obj({}),
    run: async (_a, ctx) => {
      const all = await loadAll(ctx.db)
      const names = new Map(all.people.map((p) => [p.id, p.name]))
      const sum = (key: (c: (typeof all.costs)[number]) => string) =>
        all.costs.reduce<Record<string, number>>((m, c) => ((m[key(c)] = (m[key(c)] ?? 0) + c.amount_cents / 100), m), {})
      return {
        costs: all.costs.map((c) => ({ ...c, amount_aud: c.amount_cents / 100, paid_by: c.paid_by ? names.get(c.paid_by) : null, repaid_by: REPAID_LABEL[c.repaid_by] })),
        totals_by_payer: sum((c) => (c.paid_by ? (names.get(c.paid_by) ?? '?') : 'Unknown')),
        totals_by_repayment: sum((c) => REPAID_LABEL[c.repaid_by]),
        totals_by_tax_category: sum((c) => c.tax_category),
      }
    },
  },
  {
    name: 'list_contacts',
    title: 'Contacts',
    description: 'Agents, trades, charities, council, utilities and neighbours.',
    inputSchema: obj({}),
    run: async (_a, ctx) => (await ctx.db.prepare('SELECT * FROM contacts ORDER BY role, name').all()).results,
  },
  {
    name: 'search',
    title: 'Search',
    description: 'Find tasks, rooms, contacts, costs, decisions and document links whose text contains the words.',
    inputSchema: obj({ query: str('Words to find') }, ['query']),
    run: async (a, ctx) => {
      const q = String(a.query ?? '').toLowerCase().trim()
      if (!q) return []
      const all = await loadAll(ctx.db)
      const hit = (...s: (string | null)[]) => s.some((x) => x?.toLowerCase().includes(q))
      return [
        ...all.tasks.filter((t) => hit(t.title, t.notes)).map((t) => ({ type: 'task', id: t.id, title: t.title, state: t.state })),
        ...all.areas.filter((x) => hit(x.name, x.decision, x.notes)).map((x) => ({ type: 'area', id: x.id, title: x.name })),
        ...all.contacts.filter((x) => hit(x.name, x.organisation, x.notes)).map((x) => ({ type: 'contact', id: x.id, title: x.name })),
        ...all.costs.filter((x) => hit(x.title, x.notes)).map((x) => ({ type: 'cost', id: x.id, title: x.title })),
        ...all.decisions.filter((x) => hit(x.title, x.detail)).map((x) => ({ type: 'decision', id: x.id, title: x.title })),
        ...all.links.filter((x) => hit(x.title, x.notes)).map((x) => ({ type: 'link', id: x.id, title: x.title, url: x.url })),
      ]
    },
  },
]

const taskInput = {
  title: str('Short task title'),
  notes: str('Details'),
  category: { type: 'string', enum: [...TASK_CATEGORIES] },
  priority: { type: 'string', enum: ['must', 'nice'] },
  start_date: str('YYYY-MM-DD'),
  due_date: str('YYYY-MM-DD'),
  duration_days: int('Estimated days of work (default 1)'),
  area_id: int('Room or place id (list_house)'),
  trip_id: int('Trip id (list_trips)'),
  milestone: int('1 for a milestone: a moment such as "Listed" or "Keys handed over", shown as a diamond at its due date. 0 for ordinary work.'),
  parent_id: int('Id of the task this is a subtask of (tasks nest at most 3 levels). A task with subtasks spans them on the Gantt.'),
  owners: ids('Person ids (get_overview)'),
  depends_on: ids('Ids of tasks that must finish first'),
}

export const WRITE_TOOLS: ToolDef[] = [
  {
    name: 'add_tasks',
    title: 'Add draft tasks',
    description: 'Add up to 30 tasks. They arrive as DRAFTS that a person reviews and accepts in the app. Read list_tasks with state "all" first so you do not add duplicates.',
    write: true,
    inputSchema: obj({ tasks: { type: 'array', maxItems: 30, items: obj(taskInput, ['title']) } }, ['tasks']),
    run: async (a, ctx) => {
      const list = (a.tasks as Record<string, unknown>[]) ?? []
      const added: { id: number; title: string }[] = []
      for (const t of list.slice(0, 30)) {
        const res = await createTask(ctx.db, t, CLAUDE_ID, { state: 'draft', source: 'claude' })
        if ('error' in res) return { error: `"${String(t.title)}": ${res.error}`, added }
        await log(ctx, 'add_tasks', 'task', res.task.id, null, res.task)
        added.push({ id: res.task.id, title: res.task.title })
      }
      return { added, note: 'Added as drafts for review in the app.' }
    },
  },
  {
    name: 'update_task',
    title: 'Update a task',
    description: 'Change a task’s details, owners, dates or dependencies, or its status (todo, in_progress, waiting, blocked, done). Pass the version from list_tasks so someone else’s edit is not overwritten. Claude cannot accept or reject drafts.',
    write: true,
    inputSchema: obj({ id: int('Task id'), version: int('Version you last read'), status: { type: 'string', enum: Object.keys(STATUS_LABEL) }, ...taskInput }, ['id', 'version']),
    run: async (a, ctx) => {
      const { id, version, ...patch } = a as { id: number; version: number } & Record<string, unknown>
      const before = await loadTask(ctx.db, id)
      const res = await updateTask(ctx.db, id, patch, CLAUDE_ID, version)
      if ('conflict' in res) return { error: 'Someone changed this task since you read it. Read it again and retry.', current: res.conflict }
      if ('error' in res) return { error: res.error }
      await log(ctx, 'update_task', 'task', id, before, res.task)
      return res.task
    },
  },
  {
    name: 'add_cost',
    title: 'Add a cost',
    description: 'Record money spent. amount_aud in dollars. repaid_by: mum_estate, future_rent (held against the rent or sale proceeds), shared or not_set.',
    write: true,
    inputSchema: obj(
      {
        title: str('What it was'),
        amount_aud: { type: 'number' },
        date: str('YYYY-MM-DD'),
        paid_by: int('Person id'),
        repaid_by: { type: 'string', enum: ['not_set', 'mum_estate', 'future_rent', 'shared'] },
        tax_category: { type: 'string', enum: [...TAX_CATEGORIES] },
        task_id: int('Linked task'),
        trip_id: int('Linked trip'),
        notes: str('Notes'),
      },
      ['title', 'amount_aud', 'date'],
    ),
    run: async (a, ctx) => {
      const { amount_aud, ...rest } = a as { amount_aud: number } & Record<string, unknown>
      const v = clean('costs', { ...rest, amount_cents: Math.round(Number(amount_aud) * 100) }, true)
      if (!v.ok) return { error: v.error }
      const row = await insertStmt(ctx.db, 'costs', v.data, CLAUDE_ID).first<{ id: number }>()
      const after = await getRow(ctx.db, 'costs', row!.id)
      await log(ctx, 'add_cost', 'cost', row!.id, null, after)
      return after
    },
  },
  {
    name: 'add_contact',
    title: 'Add a contact',
    description: 'Add an agent, trade, charity, council, utility or neighbour: a company (kind company) or a person, who can belong to a company (company_id from list_contacts).',
    write: true,
    inputSchema: obj(
      { name: str('Name'), kind: { type: 'string', enum: ['company', 'person'] }, company_id: int('The company this person works for'), role: { type: 'string', enum: ['Agent', 'Trade', 'Charity', 'Council', 'Utility', 'Neighbour', 'Other'] }, phone: str('Phone'), email: str('Email'), website: str('https://…'), notes: str('Notes') },
      ['name'],
    ),
    run: async (a, ctx) => {
      const v = clean('contacts', a, true)
      if (!v.ok) return { error: v.error }
      const problem = await contactRules(ctx.db, v.data, null)
      if (problem) return { error: problem }
      const row = await insertStmt(ctx.db, 'contacts', v.data, CLAUDE_ID).first<{ id: number }>()
      const after = await getRow(ctx.db, 'contacts', row!.id)
      await log(ctx, 'add_contact', 'contact', row!.id, null, after)
      return after
    },
  },
  {
    name: 'add_decision',
    title: 'Add a decision',
    description: 'Add a decision. Status: draft (the default: an idea written down), proposed (put to the family), agreed or rejected. The family agrees by phone or text, so use agreed or rejected only when the person tells you that happened, with decided_on (YYYY-MM-DD).',
    write: true,
    inputSchema: obj({ title: str('The decision'), detail: str('Details and reasons'), status: { type: 'string', enum: Object.keys(DECISION_STATUS_LABEL) }, decided_on: str('The date it was agreed or rejected, YYYY-MM-DD') }, ['title']),
    run: async (a, ctx) => {
      const status = (a.status as string | undefined) ?? 'draft'
      if ((status === 'agreed' || status === 'rejected') && !a.decided_on) return { error: 'Give decided_on for an agreed or rejected decision.' }
      const v = clean('decisions', { ...a, status, decided_on: status === 'agreed' || status === 'rejected' ? a.decided_on : null }, true)
      if (!v.ok) return { error: v.error }
      const row = await insertStmt(ctx.db, 'decisions', v.data, CLAUDE_ID).first<{ id: number }>()
      const after = await getRow(ctx.db, 'decisions', row!.id)
      await log(ctx, 'add_decision', 'decision', row!.id, null, after)
      return after
    },
  },
]
