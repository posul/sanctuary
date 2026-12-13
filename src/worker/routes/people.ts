// Admin: add people (they become task owners), change details, reset passwords, switch off access.
import { Hono } from 'hono'
import type { AppEnv } from '../env'
import { requireAdmin } from '../lib/auth'
import { hashPassword, passwordProblem } from '../lib/password'
import { isUsername } from '../../shared/types'
import { idOf } from './crud'

export const peopleRoutes = new Hono<AppEnv>()
peopleRoutes.use('/admin/people/*', requireAdmin())
peopleRoutes.use('/admin/people', requireAdmin())

const COLOURS = ['c1', 'c2', 'c3', 'c4', 'c5', 'c6']

peopleRoutes.post('/admin/people', async (c) => {
  const b = await c.req.json<{ name?: string; username?: string; email?: string; password?: string; is_admin?: boolean }>()
  const name = String(b.name ?? '').trim()
  const username = String(b.username ?? '').trim().toLowerCase()
  if (!name) return c.json({ error: 'Name is required.' }, 400)
  if (!isUsername(username)) return c.json({ error: 'Username: an email address, or 2 to 32 letters, digits, dots, dashes or underscores.' }, 400)
  const problem = passwordProblem(b.password)
  if (problem) return c.json({ error: problem }, 400)
  const taken = await c.env.DB.prepare('SELECT 1 FROM people WHERE username = ?').bind(username).first()
  if (taken) return c.json({ error: 'That username is taken.' }, 400)
  const count = (await c.env.DB.prepare('SELECT COUNT(*) AS n FROM people WHERE id <> 0').first<{ n: number }>())!.n
  await c.env.DB.prepare('INSERT INTO people (name, username, email, password_hash, is_admin, colour) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(name, username, String(b.email ?? '').trim() || (username.includes('@') ? username : null), await hashPassword(b.password!), b.is_admin ? 1 : 0, COLOURS[count % COLOURS.length])
    .run()
  return c.json({ ok: true }, 201)
})

peopleRoutes.patch('/admin/people/:id', async (c) => {
  const id = idOf(c.req.param('id'))
  if (!id) return c.json({ error: 'Bad id.' }, 400)
  const b = await c.req.json<{ name?: string; email?: string | null; is_admin?: boolean; active?: boolean; password?: string }>()
  if (id === c.get('personId') && (b.is_admin === false || b.active === false)) {
    return c.json({ error: "You can't remove your own admin rights or access." }, 400)
  }
  const sets: string[] = []
  const binds: unknown[] = []
  const add = (sql: string[], v: unknown) => {
    sets.push(...sql)
    binds.push(v)
  }
  if (b.name !== undefined) {
    const name = String(b.name ?? '').trim()
    if (!name) return c.json({ error: 'Name is required.' }, 400)
    add(['name = ?'], name)
  }
  if (b.email !== undefined) add(['email = ?'], String(b.email ?? '').trim() || null)
  if (b.is_admin !== undefined) add(['is_admin = ?'], b.is_admin ? 1 : 0)
  if (b.active !== undefined) add(['active = ?', 'session_epoch = session_epoch + 1'], b.active ? 1 : 0)
  if (b.password !== undefined) {
    const problem = passwordProblem(b.password)
    if (problem) return c.json({ error: problem }, 400)
    sets.push('password_hash = ?', 'session_epoch = session_epoch + 1')
    binds.push(await hashPassword(b.password))
  }
  if (!sets.length) return c.json({ ok: true })
  await c.env.DB.prepare(`UPDATE people SET ${sets.join(', ')} WHERE id = ? AND id <> 0`).bind(...binds, id).run()
  return c.json({ ok: true })
})
