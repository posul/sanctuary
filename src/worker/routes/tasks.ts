import { Hono } from 'hono'
import type { AppEnv } from '../env'
import { createTask, moveTask, setTaskState, updateTask } from '../db/tasks'
import { idOf } from './crud'

export const taskRoutes = new Hono<AppEnv>()

// People add active tasks by default; "Save as draft" (or a quick add on the phone) sends draft: true.
taskRoutes.post('/tasks', async (c) => {
  const body = await c.req.json<Record<string, unknown> & { draft?: boolean }>()
  const res = await createTask(c.env.DB, body, c.get('personId'), { state: body.draft ? 'draft' : 'active', source: 'person' })
  if ('error' in res) return c.json(res, 400)
  return c.json(res.task, 201)
})

taskRoutes.patch('/tasks/:id', async (c) => {
  const id = idOf(c.req.param('id'))
  if (id === null) return c.json({ error: 'Bad id.' }, 400)
  const body = await c.req.json<Record<string, unknown> & { version?: number; force?: boolean }>()
  const res = await updateTask(c.env.DB, id, body, c.get('personId'), body.force ? null : (body.version ?? null))
  if ('conflict' in res) return c.json({ error: 'conflict', current: res.conflict }, 409)
  if ('error' in res) return c.json({ error: res.error }, (res.status ?? 400) as 400)
  return c.json(res.task)
})

// Drag to reorder: { parent_id, before_id | after_id }.
taskRoutes.post('/tasks/:id/move', async (c) => {
  const id = idOf(c.req.param('id'))
  if (id === null) return c.json({ error: 'Bad id.' }, 400)
  const res = await moveTask(c.env.DB, id, await c.req.json(), c.get('personId'))
  if ('error' in res) return c.json({ error: res.error }, (res.status ?? 400) as 400)
  return c.json(res.task)
})

for (const [path, state] of [['accept', 'active'], ['reject', 'rejected'], ['to-draft', 'draft']] as const) {
  taskRoutes.post(`/tasks/:id/${path}`, async (c) => {
    const id = idOf(c.req.param('id'))
    if (id === null) return c.json({ error: 'Bad id.' }, 400)
    const task = await setTaskState(c.env.DB, id, state, c.get('personId'))
    return task ? c.json(task) : c.json({ error: 'Not found.' }, 404)
  })
}

taskRoutes.delete('/tasks/:id', async (c) => {
  const id = idOf(c.req.param('id'))
  if (id === null) return c.json({ error: 'Bad id.' }, 400)
  // Its subtasks move up a level rather than disappearing with it.
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE tasks SET parent_id = (SELECT parent_id FROM tasks WHERE id = ?), version = version + 1 WHERE parent_id = ?').bind(id, id),
    c.env.DB.prepare('DELETE FROM tasks WHERE id = ?').bind(id),
  ])
  return c.json({ ok: true })
})
