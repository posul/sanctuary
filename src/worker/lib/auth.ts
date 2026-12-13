// Sessions and sign-in limits. A session is a random token in an HttpOnly, Secure, SameSite=Strict
// cookie, stored in KV for 30 days. Changing a password (or an admin reset) bumps the person's
// session_epoch, which ends every session they had.
import type { Context, MiddlewareHandler } from 'hono'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'
import type { AppEnv, Env } from '../env'
import { accessEnabled, verifyAccess } from './access'

const COOKIE = 'sanctuary_session'
const SESSION_TTL = 60 * 60 * 24 * 30
const MAX_FAILS = 5
const FAIL_WINDOW = 15 * 60

interface SessionRow { personId: number; epoch: number }

const randomToken = () => [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, '0')).join('')

export async function startSession(c: Context<AppEnv>, personId: number, epoch: number) {
  const token = randomToken()
  await c.env.KV.put(`session:${token}`, JSON.stringify({ personId, epoch } satisfies SessionRow), { expirationTtl: SESSION_TTL })
  setCookie(c, COOKIE, token, {
    httpOnly: true,
    secure: new URL(c.req.url).protocol === 'https:',
    sameSite: 'Strict',
    path: '/',
    maxAge: SESSION_TTL,
  })
}

export async function endSession(c: Context<AppEnv>) {
  const token = getCookie(c, COOKIE)
  if (token) await c.env.KV.delete(`session:${token}`)
  deleteCookie(c, COOKIE, { path: '/' })
}

/** The signed-in person, or null. Checks the session epoch and that the person is still active. */
export async function sessionPerson(c: Context<AppEnv>): Promise<{ id: number; is_admin: number } | null> {
  const token = getCookie(c, COOKIE)
  if (!token || !/^[0-9a-f]{64}$/.test(token)) return null
  const s = await c.env.KV.get<SessionRow>(`session:${token}`, 'json')
  if (!s) return null
  const p = await c.env.DB.prepare('SELECT id, is_admin, session_epoch FROM people WHERE id = ? AND active = 1')
    .bind(s.personId)
    .first<{ id: number; is_admin: number; session_epoch: number }>()
  if (!p || p.session_epoch !== s.epoch) return null
  return p
}

/** Cloudflare Access (when configured) for every API call, including sign-in. */
export const requireAccess = (): MiddlewareHandler<AppEnv> => async (c, next) => {
  if (accessEnabled(c.env) && (await verifyAccess(c.env, c.req.raw)) === null) {
    return c.json({ error: 'Cloudflare Access sign-in required.' }, 403)
  }
  await next()
}

/** Changes must come from the app itself: a custom header a cross-site form cannot send. */
export const requireSameApp = (): MiddlewareHandler<AppEnv> => async (c, next) => {
  if (!['GET', 'HEAD', 'OPTIONS'].includes(c.req.method) && c.req.header('X-Sanctuary') !== '1') {
    return c.json({ error: 'Bad request.' }, 400)
  }
  await next()
}

export const requireSession = (): MiddlewareHandler<AppEnv> => async (c, next) => {
  const p = await sessionPerson(c)
  if (!p) return c.json({ error: 'Not signed in.' }, 401)
  c.set('personId', p.id)
  c.set('isAdmin', !!p.is_admin)
  await next()
}

export const requireAdmin = (): MiddlewareHandler<AppEnv> => async (c, next) => {
  if (!c.get('isAdmin')) return c.json({ error: 'Admins only.' }, 403)
  await next()
}

/** Failed sign-ins are counted per username and per IP; 5 in 15 minutes locks that pair out. */
export async function tooManyFails(env: Env, ip: string, username: string): Promise<boolean> {
  const [a, b] = await Promise.all([env.KV.get(`fail:ip:${ip}`), env.KV.get(`fail:user:${username}`)])
  return Number(a ?? 0) >= MAX_FAILS * 2 || Number(b ?? 0) >= MAX_FAILS
}

export async function recordFail(env: Env, ip: string, username: string) {
  for (const key of [`fail:ip:${ip}`, `fail:user:${username}`]) {
    const n = Number((await env.KV.get(key)) ?? 0) + 1
    await env.KV.put(key, String(n), { expirationTtl: FAIL_WINDOW })
  }
}

export async function clearFails(env: Env, username: string) {
  await env.KV.delete(`fail:user:${username}`)
}
