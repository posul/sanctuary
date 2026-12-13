import { OAuthProvider } from '@cloudflare/workers-oauth-provider'
import { Hono } from 'hono'
import type { AppEnv, Env } from './env'
import { requireAccess, requireSameApp, requireSession } from './lib/auth'
import { saveBackup } from './lib/backup'
import { handleMcpRequest, type McpProps } from './mcp/server'
import { authRoutes } from './routes/auth'
import { claudeAdminRoutes } from './routes/claudeAdmin'
import { crudRoutes } from './routes/crud'
import { contactRules, releasePeople, syncCompanyName } from './db/contacts'
import { extraRoutes } from './routes/extras'
import { mcpAuthRoutes } from './routes/mcpAuth'
import { peopleRoutes } from './routes/people'
import { photoRoutes } from './routes/photos'
import { taskRoutes } from './routes/tasks'

const app = new Hono<AppEnv>()

// Security headers on everything the Worker answers (static files get theirs from public/_headers).
app.use('*', async (c, next) => {
  await next()
  c.header('X-Content-Type-Options', 'nosniff')
  c.header('Referrer-Policy', 'same-origin')
  c.header('Strict-Transport-Security', 'max-age=31536000; includeSubDomains')
  if (!c.res.headers.get('X-Frame-Options')) c.header('X-Frame-Options', 'DENY')
  if (c.req.path.startsWith('/api/')) c.header('Cache-Control', c.res.headers.get('Cache-Control') ?? 'no-store')
})

app.route('/', mcpAuthRoutes)

const api = new Hono<AppEnv>()
api.use('*', requireAccess())
api.use('*', requireSameApp())
api.route('/auth', authRoutes)

const signedIn = new Hono<AppEnv>()
signedIn.use('*', requireSession())
signedIn.route('/', extraRoutes)
signedIn.route('/', taskRoutes)
signedIn.route('/', photoRoutes)
signedIn.route('/', peopleRoutes)
signedIn.route('/', claudeAdminRoutes)
signedIn.route('/', crudRoutes('areas', '/areas'))
signedIn.route('/', crudRoutes('costs', '/costs'))
signedIn.route('/', crudRoutes('contacts', '/contacts', { check: contactRules, after: syncCompanyName, beforeDelete: releasePeople }))
signedIn.route('/', crudRoutes('decisions', '/decisions'))
signedIn.route('/', crudRoutes('items', '/items'))
signedIn.route('/', crudRoutes('doc_links', '/links'))
api.route('/', signedIn)

app.route('/api', api)
app.notFound((c) => (c.req.path.startsWith('/api/') ? c.json({ error: 'Not found.' }, 404) : c.env.ASSETS.fetch(c.req.raw)))
app.onError((err, c) => {
  console.error(err)
  return c.json({ error: 'Something went wrong on the server.' }, 500)
})

const provider = new OAuthProvider<Env>({
  apiRoute: '/mcp',
  apiHandler: {
    fetch: (request, env, ctx) => handleMcpRequest(request, env as Env, (ctx as ExecutionContext & { props?: McpProps }).props),
  },
  defaultHandler: { fetch: (request, env, ctx) => app.fetch(request, env, ctx) },
  authorizeEndpoint: '/authorize',
  tokenEndpoint: '/oauth/token',
  clientRegistrationEndpoint: '/oauth/register',
  clientIdMetadataDocumentEnabled: true,
  scopesSupported: ['plan:read', 'plan:write'],
})

export default {
  fetch: (request, env, ctx) => provider.fetch(request, env, ctx),
  scheduled: (_controller, env, ctx) => {
    ctx.waitUntil(saveBackup(env))
  },
} satisfies ExportedHandler<Env>
