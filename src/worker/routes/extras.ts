// Trips (with who is going), decisions (with who agreed), the project record, and the bootstrap read.
import { Hono } from 'hono'
import type { AppEnv } from '../env'
import { loadAll, loadDecisions, loadTrips } from '../db/load'
import { insertStmt, now, updateStmt } from '../db/rows'
import { clean } from '../db/validate'
import { idOf } from './crud'

export const extraRoutes = new Hono<AppEnv>()

extraRoutes.get('/bootstrap', async (c) => {
  const id = c.get('personId')
  const me = await c.env.DB.prepare('SELECT id, name, username, is_admin, last_visit_at, previous_visit_at FROM people WHERE id = ?')
    .bind(id)
    .first<{ id: number; name: string; username: string; is_admin: number; last_visit_at: string | null; previous_visit_at: string | null }>()
  // A visit counts once per 30 minutes, so "changes since your last visit" survives a few reloads.
  const last = me!.last_visit_at ? Date.parse(me!.last_visit_at) : 0
  let previous = me!.previous_visit_at
  if (Date.now() - last > 30 * 60_000) {
    previous = me!.last_visit_at
    await c.env.DB.prepare('UPDATE people SET previous_visit_at = last_visit_at, last_visit_at = ? WHERE id = ?').bind(now(), id).run()
  }
  const all = await loadAll(c.env.DB)
  return c.json({ me: { id: me!.id, name: me!.name, username: me!.username, is_admin: !!me!.is_admin, previous_visit_at: previous }, ...all })
})

extraRoutes.patch('/project', async (c) => {
  const body = await c.req.json<Record<string, unknown>>()
  const v = clean('project', body)
  if (!v.ok) return c.json({ error: v.error }, 400)
  if (Object.keys(v.data).length) await updateStmt(c.env.DB, 'project', 1, v.data, c.get('personId'), null).run()
  return c.json(await c.env.DB.prepare('SELECT * FROM project WHERE id = 1').first())
})

const peopleList = (v: unknown) => (Array.isArray(v) && v.every((x) => Number.isInteger(x) && x > 0) ? [...new Set(v as number[])] : null)

extraRoutes.post('/trips', async (c) => {
  const body = await c.req.json<Record<string, unknown>>()
  const v = clean('trips', body, true)
  if (!v.ok) return c.json({ error: v.error }, 400)
  if ((v.data.end_date as string) < (v.data.start_date as string)) return c.json({ error: 'The trip ends before it starts.' }, 400)
  const row = await insertStmt(c.env.DB, 'trips', v.data, c.get('personId')).first<{ id: number }>()
  const people = peopleList(body.people) ?? []
  if (people.length) await c.env.DB.batch(people.map((p) => c.env.DB.prepare('INSERT INTO trip_people (trip_id, person_id) VALUES (?, ?)').bind(row!.id, p)))
  return c.json((await loadTrips(c.env.DB)).find((t) => t.id === row!.id), 201)
})

extraRoutes.patch('/trips/:id', async (c) => {
  const id = idOf(c.req.param('id'))
  if (id === null) return c.json({ error: 'Bad id.' }, 400)
  const body = await c.req.json<Record<string, unknown> & { version?: number; force?: boolean }>()
  const v = clean('trips', body)
  if (!v.ok) return c.json({ error: v.error }, 400)
  const res = await updateStmt(c.env.DB, 'trips', id, v.data, c.get('personId'), body.force ? null : (body.version ?? null)).run()
  const current = (await loadTrips(c.env.DB)).find((t) => t.id === id)
  if (!current) return c.json({ error: 'Not found.' }, 404)
  if (res.meta.changes === 0) return c.json({ error: 'conflict', current }, 409)
  const people = peopleList(body.people)
  if (people) {
    await c.env.DB.batch([
      c.env.DB.prepare('DELETE FROM trip_people WHERE trip_id = ?').bind(id),
      ...people.map((p) => c.env.DB.prepare('INSERT INTO trip_people (trip_id, person_id) VALUES (?, ?)').bind(id, p)),
    ])
  }
  return c.json((await loadTrips(c.env.DB)).find((t) => t.id === id))
})

extraRoutes.delete('/trips/:id', async (c) => {
  const id = idOf(c.req.param('id'))
  if (id === null) return c.json({ error: 'Bad id.' }, 400)
  await c.env.DB.prepare('DELETE FROM trips WHERE id = ?').bind(id).run()
  return c.json({ ok: true })
})

extraRoutes.post('/decisions/:id/agree', async (c) => {
  const id = idOf(c.req.param('id'))
  if (id === null) return c.json({ error: 'Bad id.' }, 400)
  const { agree } = await c.req.json<{ agree?: boolean }>()
  const me = c.get('personId')
  await c.env.DB.prepare(
    agree === false
      ? 'DELETE FROM decision_agreements WHERE decision_id = ? AND person_id = ?'
      : 'INSERT OR IGNORE INTO decision_agreements (decision_id, person_id) VALUES (?, ?)',
  )
    .bind(id, me)
    .run()
  return c.json((await loadDecisions(c.env.DB)).find((d) => d.id === id))
})
