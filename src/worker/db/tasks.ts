// Task writes shared by the app's routes and Claude's write tools.
import type { Task } from '../../shared/types'
import { loadTask } from './load'
import { insertStmt, now, updateStmt } from './rows'
import { parentProblem } from '../../shared/tree'
import { clean } from './validate'

/** Checks a new parent against the depth limit and loops. */
async function checkParent(db: D1Database, taskId: number | null, parentId: unknown): Promise<string | null> {
  if (parentId == null) return null
  const all = (await db.prepare('SELECT id, parent_id FROM tasks').all<{ id: number; parent_id: number | null }>()).results
  return parentProblem(taskId, parentId as number, all)
}

export interface TaskRelations { owners?: unknown; depends_on?: unknown; contacts?: unknown }

const ids = (v: unknown): number[] | null =>
  Array.isArray(v) && v.every((x) => Number.isInteger(x) && x >= 0) ? [...new Set(v as number[])] : null

/** Statements that replace a task's owners / dependencies / contacts when those arrays are given. */
function relationStmts(db: D1Database, taskId: number, rel: TaskRelations): D1PreparedStatement[] | string {
  const out: D1PreparedStatement[] = []
  const sets: [unknown, string, string][] = [
    [rel.owners, 'task_owners', 'person_id'],
    [rel.depends_on, 'task_links', 'depends_on_id'],
    [rel.contacts, 'task_contacts', 'contact_id'],
  ]
  for (const [value, table, col] of sets) {
    if (value === undefined) continue
    const list = ids(value)
    if (!list) return `${table.replace('task_', '')} must be a list of ids.`
    out.push(db.prepare(`DELETE FROM ${table} WHERE task_id = ?`).bind(taskId))
    for (const id of list) {
      if (table === 'task_links' && id === taskId) continue
      out.push(db.prepare(`INSERT OR IGNORE INTO ${table} (task_id, ${col}) VALUES (?, ?)`).bind(taskId, id))
    }
  }
  return out
}

export async function createTask(
  db: D1Database,
  input: Record<string, unknown> & TaskRelations,
  editorId: number,
  opts: { state: 'draft' | 'active'; source: Task['source'] },
): Promise<{ task: Task } | { error: string }> {
  const v = clean('tasks', input, true)
  if (!v.ok) return { error: v.error }
  const parentErr = await checkParent(db, null, v.data.parent_id)
  if (parentErr) return { error: parentErr }
  const extra: Record<string, unknown> = { state: opts.state, source: opts.source }
  if (opts.state === 'active') Object.assign(extra, { accepted_by: editorId, accepted_at: now() })
  // New tasks go last, or straight after the row they were typed under (after_id).
  extra.sort_order = await slotAfter(db, input.after_id)
  const row = await insertStmt(db, 'tasks', v.data, editorId, extra).first<{ id: number }>()
  const rel = relationStmts(db, row!.id, input)
  if (typeof rel === 'string') return { error: rel }
  if (rel.length) await db.batch(rel)
  return { task: (await loadTask(db, row!.id))! }
}

/**
 * A free sort_order just after task `afterId` (opening a gap by moving everything later down by 10),
 * or after every task when there is none.
 */
async function slotAfter(db: D1Database, afterId: unknown, skip = -1): Promise<number> {
  const ref = Number.isInteger(afterId) ? await db.prepare('SELECT sort_order FROM tasks WHERE id = ?').bind(afterId).first<{ sort_order: number }>() : null
  if (!ref) {
    const max = await db.prepare('SELECT COALESCE(MAX(sort_order), 0) AS m FROM tasks WHERE id <> ?').bind(skip).first<{ m: number }>()
    return (max?.m ?? 0) + 10
  }
  await db.prepare('UPDATE tasks SET sort_order = sort_order + 10 WHERE sort_order > ? AND id <> ?').bind(ref.sort_order, skip).run()
  return ref.sort_order + 5
}

/** A free sort_order just before task `beforeId`. */
async function slotBefore(db: D1Database, beforeId: number, skip: number): Promise<number | null> {
  const ref = await db.prepare('SELECT sort_order FROM tasks WHERE id = ?').bind(beforeId).first<{ sort_order: number }>()
  if (!ref) return null
  await db.prepare('UPDATE tasks SET sort_order = sort_order + 10 WHERE sort_order >= ? AND id <> ?').bind(ref.sort_order, skip).run()
  return ref.sort_order
}

/**
 * Moves a task (its subtasks come with it, since they point at it) under `parentId`, before or after
 * another task, or last. Order isn't versioned: dragging never clashes with someone's edit.
 */
export async function moveTask(
  db: D1Database,
  id: number,
  to: { parent_id?: unknown; before_id?: unknown; after_id?: unknown },
  editorId: number,
): Promise<{ task: Task } | { error: string; status?: number }> {
  const before = await loadTask(db, id)
  if (!before) return { error: 'Not found.', status: 404 }
  const parentId = to.parent_id ?? null
  if (parentId !== null && !Number.isInteger(parentId)) return { error: 'parent_id must be a task id.' }
  if (parentId !== before.parent_id) {
    const parentErr = await checkParent(db, id, parentId)
    if (parentErr) return { error: parentErr }
  }
  for (const k of ['before_id', 'after_id'] as const) if (to[k] === id) return { error: 'A task cannot move next to itself.' }
  const slot = Number.isInteger(to.before_id) ? await slotBefore(db, to.before_id as number, id) : await slotAfter(db, to.after_id, id)
  if (slot === null) return { error: 'That task no longer exists.' }
  await db
    .prepare('UPDATE tasks SET parent_id = ?, sort_order = ?, version = version + 1, last_edited_by = ?, last_edited_at = ? WHERE id = ?')
    .bind(parentId, slot, editorId, now(), id)
    .run()
  return { task: (await loadTask(db, id))! }
}

export async function updateTask(
  db: D1Database,
  id: number,
  input: Record<string, unknown> & TaskRelations,
  editorId: number,
  version: number | null,
): Promise<{ task: Task } | { conflict: Task } | { error: string; status?: number }> {
  const v = clean('tasks', input)
  if (!v.ok) return { error: v.error }
  const before = await loadTask(db, id)
  if (!before) return { error: 'Not found.', status: 404 }
  if ('parent_id' in v.data && v.data.parent_id !== before.parent_id) {
    const parentErr = await checkParent(db, id, v.data.parent_id)
    if (parentErr) return { error: parentErr }
  }
  const data = { ...v.data }
  if (data.status === 'done' && before.status !== 'done') Object.assign(data, { done_by: editorId, done_at: now() })
  if (data.status && data.status !== 'done' && before.status === 'done') Object.assign(data, { done_by: null, done_at: null })
  const rel = relationStmts(db, id, input)
  if (typeof rel === 'string') return { error: rel }
  const res = await updateStmt(db, 'tasks', id, data, editorId, version).run()
  if (res.meta.changes === 0) return { conflict: before }
  if (rel.length) await db.batch(rel)
  return { task: (await loadTask(db, id))! }
}

export async function setTaskState(db: D1Database, id: number, state: 'draft' | 'active' | 'rejected', editorId: number) {
  const accepted = state === 'active' ? [editorId, now()] : [null, null]
  await db
    .prepare('UPDATE tasks SET state = ?, accepted_by = ?, accepted_at = ?, version = version + 1, last_edited_by = ?, last_edited_at = ? WHERE id = ?')
    .bind(state, ...accepted, editorId, now(), id)
    .run()
  return loadTask(db, id)
}
