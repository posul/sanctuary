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

// Delete someone added by mistake. Refused for yourself, for the last admin who can sign in, and for
// anyone who paid a cost (that history matters for tax; switch them off instead). Their ownerships,
// trip places and agreements go; "created/changed by" stamps that named them become blank.
const STAMPS: [string, string[]][] = [
  ['areas', ['created_by', 'last_edited_by']],
  ['items', ['taker_id', 'created_by', 'last_edited_by']],
  ['trips', ['created_by', 'last_edited_by']],
  ['contacts', ['owner_id', 'created_by', 'last_edited_by']],
  ['tasks', ['created_by', 'last_edited_by', 'accepted_by', 'done_by']],
  ['costs', ['created_by', 'last_edited_by']],
  ['photos', ['created_by', 'last_edited_by']],
  ['decisions', ['created_by', 'last_edited_by']],
  ['doc_links', ['created_by', 'last_edited_by']],
  ['mcp_writes', ['connected_by']],
]

peopleRoutes.delete('/admin/people/:id', async (c) => {
  const id = idOf(c.req.param('id'))
  if (!id) return c.json({ error: 'Bad id.' }, 400)
  if (id === c.get('personId')) return c.json({ error: "You can't delete yourself." }, 400)
  const db = c.env.DB
  const p = await db.prepare('SELECT id, name, is_admin, active FROM people WHERE id = ? AND id <> 0').bind(id).first<{ name: string; is_admin: number; active: number }>()
  if (!p) return c.json({ error: 'Not found.' }, 404)
  const admins = (await db.prepare('SELECT COUNT(*) AS n FROM people WHERE is_admin = 1 AND active = 1 AND id <> 0 AND id <> ?').bind(id).first<{ n: number }>())!.n
  if (admins === 0) return c.json({ error: `${p.name} is the only admin who can sign in. Make someone else an admin first.` }, 400)
  const paid = (await db.prepare('SELECT COUNT(*) AS n FROM costs WHERE paid_by = ?').bind(id).first<{ n: number }>())!.n
  if (paid) return c.json({ error: `${p.name} paid ${paid} cost${paid === 1 ? '' : 's'}, which must stay on record. Switch them off instead.` }, 400)
  const avatar = await db.prepare('SELECT avatar_key FROM people WHERE id = ?').bind(id).first<{ avatar_key: string | null }>()
  if (avatar?.avatar_key) await c.env.FILES.delete(avatar.avatar_key)
  await db.batch([
    db.prepare('DELETE FROM task_owners WHERE person_id = ?').bind(id),
    db.prepare('DELETE FROM trip_people WHERE person_id = ?').bind(id),
    ...STAMPS.flatMap(([table, cols]) => cols.map((col) => db.prepare(`UPDATE ${table} SET ${col} = NULL WHERE ${col} = ?`).bind(id))),
    db.prepare('UPDATE project SET last_edited_by = NULL WHERE last_edited_by = ?').bind(id),
    db.prepare('DELETE FROM people WHERE id = ?').bind(id),
  ])
  return c.json({ ok: true })
})

// A person's photo: an admin can change anyone's, everyone their own; anyone signed in can see it.
// A square JPEG made in the browser (AvatarCropper).
const AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/webp']
peopleRoutes.post('/people/:id/avatar', async (c) => {
  const id = idOf(c.req.param('id'))
  if (id === null || id === 0) return c.json({ error: 'Bad id.' }, 400)
  if (id !== c.get('personId') && !c.get('isAdmin')) return c.json({ error: 'Only an admin can change someone else\'s photo.' }, 403)
  const file = (await c.req.formData()).get('file')
  if (!(file instanceof File) || !AVATAR_TYPES.includes(file.type)) return c.json({ error: 'Choose a photo (JPEG, PNG or WebP).' }, 400)
  if (file.size > 2_000_000) return c.json({ error: 'That photo is over 2 MB.' }, 400)
  const old = await c.env.DB.prepare('SELECT avatar_key FROM people WHERE id = ?').bind(id).first<{ avatar_key: string | null }>()
  if (!old) return c.json({ error: 'Not found.' }, 404)
  const key = `avatars/${id}-${crypto.randomUUID()}`
  await c.env.FILES.put(key, file.stream(), { httpMetadata: { contentType: file.type } })
  await c.env.DB.prepare('UPDATE people SET avatar_key = ?, avatar_at = ? WHERE id = ?').bind(key, new Date().toISOString(), id).run()
  if (old.avatar_key) await c.env.FILES.delete(old.avatar_key)
  return c.json({ ok: true })
})

peopleRoutes.delete('/people/:id/avatar', async (c) => {
  const id = idOf(c.req.param('id'))
  if (id === null) return c.json({ error: 'Bad id.' }, 400)
  if (id !== c.get('personId') && !c.get('isAdmin')) return c.json({ error: 'Only an admin can change someone else\'s photo.' }, 403)
  const old = await c.env.DB.prepare('SELECT avatar_key FROM people WHERE id = ?').bind(id).first<{ avatar_key: string | null }>()
  await c.env.DB.prepare('UPDATE people SET avatar_key = NULL, avatar_at = NULL WHERE id = ?').bind(id).run()
  if (old?.avatar_key) await c.env.FILES.delete(old.avatar_key)
  return c.json({ ok: true })
})

peopleRoutes.get('/people/:id/avatar', async (c) => {
  const id = idOf(c.req.param('id'))
  if (id === null) return c.json({ error: 'Bad id.' }, 400)
  const row = await c.env.DB.prepare('SELECT avatar_key FROM people WHERE id = ?').bind(id).first<{ avatar_key: string | null }>()
  const obj = row?.avatar_key ? await c.env.FILES.get(row.avatar_key) : null
  if (!obj) return c.json({ error: 'No photo.' }, 404)
  return new Response(obj.body, {
    headers: { 'Content-Type': obj.httpMetadata?.contentType ?? 'image/jpeg', 'Cache-Control': 'private, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' },
  })
})
