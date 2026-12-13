// Subtasks: tasks nest up to three levels. A task with subtasks is a summary: on the Gantt it spans
// its subtasks, and its own dates are ignored for scheduling.
import type { Planned, ScheduleInput, ScheduleResult } from './schedule.ts'
import { schedule } from './schedule.ts'

export const MAX_LEVELS = 3

interface Node { id: number; parent_id: number | null }

const childrenOf = <T extends Node>(tasks: T[]) => {
  const m = new Map<number, T[]>()
  for (const t of tasks) if (t.parent_id != null) m.set(t.parent_id, [...(m.get(t.parent_id) ?? []), t])
  return m
}

/** 1 for a top-level task, 2 for a subtask, 3 below that. */
export function levelOf(id: number, tasks: Node[]): number {
  const byId = new Map(tasks.map((t) => [t.id, t]))
  let level = 1
  let p = byId.get(id)?.parent_id ?? null
  const seen = new Set([id])
  while (p != null && !seen.has(p)) {
    seen.add(p)
    level++
    p = byId.get(p)?.parent_id ?? null
  }
  return level
}

/** Ids of every task below this one. */
export function descendantsOf(id: number, tasks: Node[]): number[] {
  const kids = childrenOf(tasks)
  const out: number[] = []
  const walk = (i: number) => {
    for (const c of kids.get(i) ?? []) if (!out.includes(c.id) && c.id !== id) { out.push(c.id); walk(c.id) }
  }
  walk(id)
  return out
}

/** Levels this task and its subtasks take up (1 when it has none). */
export function heightOf(id: number, tasks: Node[]): number {
  const kids = childrenOf(tasks)
  const h = (i: number, seen: Set<number>): number =>
    1 + Math.max(0, ...(kids.get(i) ?? []).filter((c) => !seen.has(c.id)).map((c) => h(c.id, new Set([...seen, c.id]))))
  return h(id, new Set([id]))
}

/** Why `taskId` (null for a new task) can't go under `parentId`, or null when it can. */
export function parentProblem(taskId: number | null, parentId: number | null, tasks: Node[]): string | null {
  if (parentId == null) return null
  if (!tasks.some((t) => t.id === parentId)) return 'That parent task does not exist.'
  if (taskId === parentId) return 'A task cannot be part of itself.'
  if (taskId != null && descendantsOf(taskId, tasks).includes(parentId)) return 'A task cannot be part of one of its own subtasks.'
  const height = taskId == null ? 1 : heightOf(taskId, tasks)
  if (levelOf(parentId, tasks) + height > MAX_LEVELS) return `Tasks nest at most ${MAX_LEVELS} levels deep.`
  return null
}

/** Depth-first order: each task followed by its subtasks. A task whose parent isn't in the list starts its own tree. */
export function orderTree<T extends Node>(tasks: T[]): { task: T; level: number }[] {
  const ids = new Set(tasks.map((t) => t.id))
  const kids = childrenOf(tasks)
  const out: { task: T; level: number }[] = []
  const seen = new Set<number>()
  const walk = (t: T, level: number) => {
    if (seen.has(t.id)) return
    seen.add(t.id)
    out.push({ task: t, level })
    for (const c of kids.get(t.id) ?? []) walk(c, level + 1)
  }
  for (const t of tasks) if (t.parent_id == null || !ids.has(t.parent_id)) walk(t, 1)
  for (const t of tasks) walk(t, 1) // anything left (a loop) still shows
  return out
}

/**
 * Schedule with subtasks. Only leaf tasks are scheduled; a dependency on a summary task means its
 * leaves, and a summary's own dependencies pass down to its leaves. Summaries then span their leaves.
 */
export function scheduleTree(input: (ScheduleInput & { parent_id: number | null })[], opts: { today: string; target?: string | null }): ScheduleResult & { summaries: Set<number> } {
  const kids = childrenOf(input)
  const summaries = new Set(input.filter((t) => kids.has(t.id)).map((t) => t.id))
  const byId = new Map(input.map((t) => [t.id, t]))
  const leavesOf = (id: number): number[] => (summaries.has(id) ? descendantsOf(id, input).filter((d) => !summaries.has(d)) : [id])
  const inherited = (t: ScheduleInput & { parent_id: number | null }): number[] => {
    const out: number[] = []
    let p = t.parent_id
    const seen = new Set<number>()
    while (p != null && byId.has(p) && !seen.has(p)) {
      seen.add(p)
      out.push(...byId.get(p)!.depends_on)
      p = byId.get(p)!.parent_id
    }
    return out
  }
  const leaves = input
    .filter((t) => !summaries.has(t.id))
    .map((t) => ({ ...t, depends_on: [...new Set([...t.depends_on, ...inherited(t)].flatMap(leavesOf))].filter((d) => d !== t.id) }))
  const r = schedule(leaves, opts)
  for (const id of summaries) {
    const parts = leavesOf(id).map((l) => r.tasks.get(l)).filter((p): p is Planned => !!p)
    if (!parts.length) continue
    r.tasks.set(id, {
      id,
      start: parts.reduce((m, p) => (p.start < m ? p.start : m), parts[0].start),
      finish: parts.reduce((m, p) => (p.finish > m ? p.finish : m), parts[0].finish),
      slack: Math.min(...parts.map((p) => p.slack)),
      critical: parts.some((p) => p.critical),
      conflict: parts.some((p) => p.conflict),
      floating: parts.every((p) => p.floating),
    })
  }
  return { ...r, summaries }
}
