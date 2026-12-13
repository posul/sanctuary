import { Hono } from 'hono'
import type { AppEnv } from '../env'
import { clearFails, endSession, recordFail, requireSession, startSession, tooManyFails } from '../lib/auth'
import { hashPassword, passwordProblem, verifyPassword } from '../lib/password'

export const authRoutes = new Hono<AppEnv>()

authRoutes.post('/login', async (c) => {
  const { username, password } = await c.req.json<{ username?: string; password?: string }>()
  const user = String(username ?? '').trim().toLowerCase()
  const ip = c.req.header('CF-Connecting-IP') ?? 'local'
  if (await tooManyFails(c.env, ip, user)) {
    return c.json({ error: 'Too many wrong attempts. Wait 15 minutes and try again.' }, 429)
  }
  const p = await c.env.DB.prepare('SELECT id, password_hash, session_epoch FROM people WHERE username = ? AND active = 1')
    .bind(user)
    .first<{ id: number; password_hash: string | null; session_epoch: number }>()
  const ok = await verifyPassword(String(password ?? ''), p?.password_hash ?? null)
  if (!p || !ok) {
    await recordFail(c.env, ip, user)
    return c.json({ error: 'That username and password do not match.' }, 401)
  }
  await clearFails(c.env, user)
  await startSession(c, p.id, p.session_epoch)
  return c.json({ ok: true })
})

authRoutes.post('/logout', async (c) => {
  await endSession(c)
  return c.json({ ok: true })
})

authRoutes.post('/password', requireSession(), async (c) => {
  const { current, next } = await c.req.json<{ current?: string; next?: string }>()
  const problem = passwordProblem(next)
  if (problem) return c.json({ error: problem }, 400)
  const id = c.get('personId')
  const p = await c.env.DB.prepare('SELECT password_hash, session_epoch FROM people WHERE id = ?').bind(id).first<{ password_hash: string; session_epoch: number }>()
  if (!p || !(await verifyPassword(String(current ?? ''), p.password_hash))) return c.json({ error: 'Your current password is not right.' }, 400)
  const epoch = p.session_epoch + 1
  await c.env.DB.prepare('UPDATE people SET password_hash = ?, session_epoch = ? WHERE id = ?').bind(await hashPassword(next!), epoch, id).run()
  // Every other session ends; this device gets a fresh one.
  await startSession(c, id, epoch)
  return c.json({ ok: true })
})
