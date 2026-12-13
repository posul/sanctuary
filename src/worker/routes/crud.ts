// Create / versioned update / delete for the simple tables. A PATCH sends the version it last saw;
// someone else's newer edit answers 409 with the current row, and the app offers to overwrite (force).
import { Hono } from 'hono'
import type { AppEnv } from '../env'
import { getRow, insertStmt, updateStmt } from '../db/rows'
import { clean } from '../db/validate'

export const idOf = (s: string | undefined) => (s && /^\d+$/.test(s) ? Number(s) : null)

export function crudRoutes(table: string, path: string) {
  const r = new Hono<AppEnv>()

  r.post(path, async (c) => {
    const body = await c.req.json<Record<string, unknown>>()
    const v = clean(table, body, true)
    if (!v.ok) return c.json({ error: v.error }, 400)
    const row = await insertStmt(c.env.DB, table, v.data, c.get('personId')).first<{ id: number }>()
    return c.json(await getRow(c.env.DB, table, row!.id), 201)
  })

  r.patch(`${path}/:id`, async (c) => {
    const id = idOf(c.req.param('id'))
    if (id === null) return c.json({ error: 'Bad id.' }, 400)
    const body = await c.req.json<Record<string, unknown> & { version?: number; force?: boolean }>()
    const v = clean(table, body)
    if (!v.ok) return c.json({ error: v.error }, 400)
    if (Object.keys(v.data).length === 0) return c.json(await getRow(c.env.DB, table, id))
    const res = await updateStmt(c.env.DB, table, id, v.data, c.get('personId'), body.force ? null : (body.version ?? null)).run()
    const current = await getRow<{ last_edited_by: number }>(c.env.DB, table, id)
    if (!current) return c.json({ error: 'Not found.' }, 404)
    if (res.meta.changes === 0) return c.json({ error: 'conflict', current }, 409)
    return c.json(current)
  })

  r.delete(`${path}/:id`, async (c) => {
    const id = idOf(c.req.param('id'))
    if (id === null) return c.json({ error: 'Bad id.' }, 400)
    await c.env.DB.prepare(`DELETE FROM ${table} WHERE id = ?`).bind(id).run()
    return c.json({ ok: true })
  })

  return r
}
