// Gantt scheduling and the critical path (classic CPM over whole days).
//
// A task's planned span: start_date..due_date when both are set; otherwise whichever is set plus its
// duration; otherwise as early as its dependencies allow. Dependencies are finish-to-start. The project
// ends at the latest finish, or at the day before the target date (listing or lease start) when that is later. A task is critical when it
// has no slack: delaying it delays the end.
import { fromDay, toDay } from './dates.ts'

export interface ScheduleInput {
  id: number
  start_date: string | null
  due_date: string | null
  duration_days: number
  depends_on: number[]
  done?: boolean
}

export interface Planned {
  id: number
  start: string
  finish: string // inclusive last day
  slack: number
  critical: boolean
  /** True when the task's own dates start before a dependency finishes. */
  conflict: boolean
  /** True when no date came from the task itself or its dependencies (placed at "today"). */
  floating: boolean
}

export interface ScheduleResult {
  tasks: Map<number, Planned>
  end: string | null
  criticalIds: number[]
  /** Ids in a dependency loop; they are scheduled as if the loop's links were absent. */
  cycle: number[]
}

export function schedule(input: ScheduleInput[], opts: { today: string; target?: string | null }): ScheduleResult {
  const byId = new Map(input.map((t) => [t.id, t]))
  const deps = new Map(input.map((t) => [t.id, t.depends_on.filter((d) => byId.has(d) && d !== t.id)]))

  // Topological order (Kahn). Anything left over is in a cycle.
  const indeg = new Map(input.map((t) => [t.id, 0]))
  const succ = new Map<number, number[]>(input.map((t) => [t.id, []]))
  for (const [id, ds] of deps) for (const d of ds) {
    indeg.set(id, (indeg.get(id) ?? 0) + 1)
    succ.get(d)!.push(id)
  }
  const queue = input.filter((t) => indeg.get(t.id) === 0).map((t) => t.id)
  const order: number[] = []
  while (queue.length) {
    const id = queue.shift()!
    order.push(id)
    for (const s of succ.get(id)!) {
      indeg.set(s, indeg.get(s)! - 1)
      if (indeg.get(s) === 0) queue.push(s)
    }
  }
  const cycle = input.map((t) => t.id).filter((id) => !order.includes(id))
  for (const id of cycle) {
    deps.set(id, (deps.get(id) ?? []).filter((d) => !cycle.includes(d)))
    order.push(id)
  }

  const today = toDay(opts.today)
  const es = new Map<number, number>()
  const ef = new Map<number, number>()
  const conflict = new Map<number, boolean>()
  const floating = new Map<number, boolean>()

  // Forward pass.
  for (const id of order) {
    const t = byId.get(id)!
    const dur = Math.max(1, t.duration_days || 1)
    const depFinish = Math.max(-Infinity, ...deps.get(id)!.map((d) => ef.get(d)! + 1))
    let start: number
    let finish: number
    if (t.start_date && t.due_date) {
      start = toDay(t.start_date)
      finish = Math.max(start, toDay(t.due_date))
    } else if (t.start_date) {
      start = toDay(t.start_date)
      finish = start + dur - 1
    } else if (t.due_date) {
      finish = toDay(t.due_date)
      start = finish - dur + 1
    } else {
      start = Number.isFinite(depFinish) ? depFinish : today
      finish = start + dur - 1
      floating.set(id, !Number.isFinite(depFinish))
    }
    conflict.set(id, Number.isFinite(depFinish) && start < depFinish)
    es.set(id, start)
    ef.set(id, finish)
  }

  if (input.length === 0) return { tasks: new Map(), end: null, criticalIds: [], cycle }

  let end = Math.max(...order.map((id) => ef.get(id)!))
  if (opts.target) end = Math.max(end, toDay(opts.target) - 1)

  // Backward pass: latest finish without moving the end.
  const lf = new Map<number, number>()
  for (const id of [...order].reverse()) {
    const ss = succ.get(id)!.filter((s) => deps.get(s)!.includes(id))
    const limit = ss.length ? Math.min(...ss.map((s) => lf.get(s)! - (ef.get(s)! - es.get(s)!) - 1)) : end
    lf.set(id, limit)
  }

  const tasks = new Map<number, Planned>()
  const criticalIds: number[] = []
  for (const id of order) {
    const slack = lf.get(id)! - ef.get(id)!
    const done = !!byId.get(id)!.done
    const critical = !done && slack <= 0
    if (critical) criticalIds.push(id)
    tasks.set(id, {
      id,
      start: fromDay(es.get(id)!),
      finish: fromDay(ef.get(id)!),
      slack,
      critical,
      conflict: conflict.get(id) ?? false,
      floating: floating.get(id) ?? false,
    })
  }
  return { tasks, end: fromDay(end), criticalIds, cycle }
}

/** The last day any task finishes (the end without the target date). */
export const lastFinish = (r: ScheduleResult): string | null =>
  [...r.tasks.values()].reduce<string | null>((m, p) => (!m || p.finish > m ? p.finish : m), null)
