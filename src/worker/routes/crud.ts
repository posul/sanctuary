// Create / versioned update / delete for the simple tables. A PATCH sends the version it last saw;
// someone else's newer edit answers 409 with the current row, and the app offers to overwrite (force).
import { Hono } from 'hono'
import type { AppEnv } from '../env'
import { getRow, insertStmt, updateStmt } from '../db/rows'
import { clean } from '../db/validate'

export const idOf = (s: string | undefined) => (s && /^\d+$/.test(s) ? Number(s) : null)

/** Extra rules for one table: `check` may complete the data and returns an error or null; `after` runs once a write is saved. */
export interface Rules {
  check?: (db: D1Database, data: Record<string, unknown>, id: number | null) => Promise<string | null>
  after?: (db: D1Database, id: number) => Promise<unknown>
  beforeDelete?: (db: D1Database, id: number) => Promise<unknown>
}

export function crudRoutes(table: string, path: string, rules: Rules = {}) {
  const r = new Hono<AppEnv>()

  r.post(path, async (c) => {
    const body = await c.req.json<Record<string, unknown>>()
    const v = clean(table, body, true)
    if (!v.ok) return c.json({ error: v.error }, 400)
    const problem = await rules.check?.(c.env.DB, v.data, null)
    if (problem) return c.json({ error: problem }, 400)
    const row = await insertStmt(c.env.DB, table, v.data, c.get('personId')).first<{ id: number }>()
    await rules.after?.(c.env.DB, row!.id)
    return c.json(await getRow(c.env.DB, table, row!.id), 201)
  })

  r.patch(`${path}/:id`, async (c) => {
    const id = idOf(c.req.param('id'))
    if (id === null) return c.json({ error: 'Bad id.' }, 400)
    const body = await c.req.json<Record<string, unknown> & { version?: number; force?: boolean }>()
    const v = clean(table, body)
    if (!v.ok) return c.json({ error: v.error }, 400)
    if (Object.keys(v.data).length === 0) return c.json(await getRow(c.env.DB, table, id))
    const problem = await rules.check?.(c.env.DB, v.data, id)
    if (problem) return c.json({ error: problem }, 400)
    const res = await updateStmt(c.env.DB, table, id, v.data, c.get('personId'), body.force ? null : (body.version ?? null)).run()
    const current = await getRow<{ last_edited_by: number }>(c.env.DB, table, id)
    if (!current) return c.json({ error: 'Not found.' }, 404)
    if (res.meta.changes === 0) return c.json({ error: 'conflict', current }, 409)
    await rules.after?.(c.env.DB, id)
    return c.json(current)
  })

  r.delete(`${path}/:id`, async (c) => {
    const id = idOf(c.req.param('id'))
    if (id === null) return c.json({ error: 'Bad id.' }, 400)
    await rules.beforeDelete?.(c.env.DB, id)
    await c.env.DB.prepare(`DELETE FROM ${table} WHERE id = ?`).bind(id).run()
    return c.json({ ok: true })
  })

  return r
}
