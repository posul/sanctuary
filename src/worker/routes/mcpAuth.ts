// The consent page Claude opens when someone connects Sanctuary. The person signs in with their own
// username and password, so Claude's changes are recorded as "Claude for <name>".
import { AuthorizationError, type AuthRequest } from '@cloudflare/workers-oauth-provider'
import { Hono } from 'hono'
import type { AppEnv } from '../env'
import { clearFails, recordFail, tooManyFails } from '../lib/auth'
import { verifyPassword } from '../lib/password'
import type { McpProps } from '../mcp/server'

export const MCP_USER_ID = 'sanctuary'
const PENDING_TTL = 600

export const mcpAuthRoutes = new Hono<AppEnv>()

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

function page(body: string, status = 200) {
  return new Response(
    `<!doctype html><html lang="en-AU"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Connect to Sanctuary</title>
<style>
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #edf0e8; color: #1f2a1f;
         font: 17px/1.45 -apple-system, system-ui, sans-serif; padding: 24px; box-sizing: border-box; }
  main { width: 100%; max-width: 400px; background: #f9faf5; border: 1px solid #d6ddce; border-radius: 20px; padding: 28px; }
  h1 { font: 600 1.5rem/1.2 Georgia, serif; margin: 0 0 8px; }
  p, ul { color: #687564; margin: 0 0 16px; }
  label { display: block; margin: 14px 0 6px; font-size: .8rem; text-transform: uppercase; letter-spacing: .1em; color: #687564; }
  input { width: 100%; box-sizing: border-box; font: inherit; padding: 11px 13px; border-radius: 10px; border: 1px solid #d6ddce; background: #fff; }
  .row { display: flex; flex-direction: row-reverse; gap: 10px; margin-top: 18px; }
  button { flex: 1; font: inherit; font-weight: 600; padding: 11px; border-radius: 10px; border: 1px solid #d6ddce; background: transparent; }
  button.primary { background: #4a6b47; border-color: #4a6b47; color: #f4f8f1; }
  .error { color: #9e3b3b; }
  label.check { display: flex; gap: 10px; text-transform: none; letter-spacing: 0; font-size: .95rem; color: #1f2a1f; }
  label.check input { width: auto; }
</style></head><body><main>${body}</main></body></html>`,
    { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Frame-Options': 'DENY', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self' https:; frame-ancestors 'none'" } },
  )
}

function form(writes: boolean, nonce: string, client: string, error = '', username = '', allow = false) {
  return page(`
    <h1>Connect ${esc(client)}?</h1>
    <p><strong>${esc(client)}</strong> wants to read Sanctuary: tasks, trips, rooms, costs and contacts.</p>
    <form method="post" action="/authorize">
      <input type="hidden" name="nonce" value="${esc(nonce)}">
      <label for="u">Your username</label><input id="u" name="username" autocomplete="username" value="${esc(username)}" required>
      <label for="p">Your password</label><input id="p" name="password" type="password" autocomplete="current-password" required>
      ${writes ? `<label class="check"><input type="checkbox" name="allow_write" value="1"${allow ? ' checked' : ''}><span>Allow changes: add draft tasks, update tasks, add costs, contacts and proposed decisions. All logged and undoable.</span></label>` : ''}
      ${error ? `<p class="error">${esc(error)}</p>` : ''}
      <div class="row"><button name="action" value="allow" class="primary">Allow</button><button name="action" value="deny" formnovalidate>Cancel</button></div>
    </form>`)
}

mcpAuthRoutes.get('/authorize', async (c) => {
  let req: AuthRequest
  try {
    req = await c.env.OAUTH_PROVIDER.parseAuthRequest(c.req.raw)
  } catch (e) {
    if (!(e instanceof AuthorizationError)) throw e
    if (!e.redirectUri) return page(`<h1>Can't connect</h1><p>${esc(e.description)}</p>`, 400)
    const url = new URL(e.redirectUri)
    url.searchParams.set('error', e.code)
    url.searchParams.set('error_description', e.description)
    if (e.state) url.searchParams.set('state', e.state)
    return Response.redirect(url.toString(), 302)
  }
  const client = await c.env.OAUTH_PROVIDER.lookupClient(req.clientId)
  if (!client) return page("<h1>Can't connect</h1><p>Unknown app.</p>", 400)
  const nonce = crypto.randomUUID()
  const clientName = client.clientName || 'Claude'
  await c.env.KV.put(`mcp-auth:${nonce}`, JSON.stringify({ req, clientName }), { expirationTtl: PENDING_TTL })
  return form(c.env.MCP_WRITES === 'on', nonce, clientName)
})

mcpAuthRoutes.post('/authorize', async (c) => {
  const f = await c.req.parseBody()
  const nonce = String(f.nonce ?? '')
  const stored = await c.env.KV.get<{ req: AuthRequest; clientName: string } | { done: true }>(`mcp-auth:${nonce}`, 'json')
  if (!stored) return page('<h1>This link expired</h1><p>Start connecting again from Claude.</p>', 400)
  if ('done' in stored) return page('<h1>Connected</h1><p>You can close this window.</p>')
  const { req, clientName } = stored
  if (f.action === 'deny') {
    await c.env.KV.delete(`mcp-auth:${nonce}`)
    const url = new URL(req.redirectUri)
    url.searchParams.set('error', 'access_denied')
    if (req.state) url.searchParams.set('state', req.state)
    return Response.redirect(url.toString(), 302)
  }
  const writes = c.env.MCP_WRITES === 'on'
  const username = String(f.username ?? '').trim().toLowerCase()
  const allow = writes && f.allow_write === '1'
  const ip = c.req.header('CF-Connecting-IP') ?? 'local'
  if (await tooManyFails(c.env, ip, username)) return form(writes, nonce, clientName, 'Too many wrong attempts. Try again in 15 minutes.', username, allow)
  const p = await c.env.DB.prepare('SELECT id, name, password_hash FROM people WHERE username = ? AND active = 1')
    .bind(username)
    .first<{ id: number; name: string; password_hash: string | null }>()
  const ok = await verifyPassword(String(f.password ?? ''), p?.password_hash ?? null)
  if (!p || !ok) {
    await recordFail(c.env, ip, username)
    return form(writes, nonce, clientName, 'That username and password do not match.', username, allow)
  }
  await clearFails(c.env, username)
  await c.env.KV.put(`mcp-auth:${nonce}`, JSON.stringify({ done: true }), { expirationTtl: PENDING_TTL })
  const { redirectTo } = await c.env.OAUTH_PROVIDER.completeAuthorization({
    request: req,
    userId: MCP_USER_ID,
    metadata: { clientName, connectedBy: p.name, personId: p.id, connectedAt: new Date().toISOString(), canEdit: allow },
    scope: allow ? [...new Set([...req.scope, 'plan:write'])] : req.scope.filter((s) => s !== 'plan:write'),
    props: { role: allow ? 'editor' : 'reader', personId: p.id, personName: p.name, clientName } satisfies McpProps,
    // All connections share one user id; don't let a new one revoke someone else's.
    revokeExistingGrants: false,
  })
  return Response.redirect(redirectTo, 302)
})
