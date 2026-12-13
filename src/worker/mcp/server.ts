// A small stateless MCP server (Streamable HTTP, JSON responses only), as in Tripper. OAuth is in front.
import type { Env } from '../env'
import { READ_TOOLS, WRITE_TOOLS, type ToolContext, type ToolDef } from './tools'

const SUPPORTED_VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05']
const SERVER_INFO = { name: 'sanctuary', title: 'Sanctuary: getting the house ready', version: '0.1.0' }
const GUIDE =
  'Sanctuary is how Paul, Mark and Megan manage getting their mother’s house at 3 Sanctuary Place, Hillvue (Tamworth NSW) ready to sell or rent (undecided until the project outcome says otherwise; the prep is the same). ' +
  'Call get_overview first, then list_tasks, get_gantt, list_house, list_trips, list_costs, list_contacts or search. '
const READ_ONLY = GUIDE + 'This connection is read-only; changes are made in the Sanctuary app.'
const WRITE =
  GUIDE +
  'Write tools add tasks (always as drafts for a person to accept), update tasks, and add costs, contacts and decisions (draft unless the person says it was agreed or rejected). ' +
  'Nothing is de-duplicated, so read first. Every change is shown as made by Claude and logged so people can review and undo it. Claude cannot accept drafts, create trips or delete anything.'

export interface McpProps {
  role?: 'reader' | 'editor'
  personId?: number
  personName?: string
  clientName?: string
}

function writeAccess(env: Env, props?: McpProps): { ok: true } | { ok: false; why: string } {
  if (env.MCP_WRITES !== 'on') return { ok: false, why: 'Changes through Claude are switched off on this server.' }
  if (props?.role !== 'editor') return { ok: false, why: 'This connection is read-only. Reconnect and tick "Allow changes" to let Claude make changes.' }
  return { ok: true }
}

const annotations = (t: ToolDef) => (t.write ? { readOnlyHint: false, destructiveHint: false, openWorldHint: false } : { readOnlyHint: true, openWorldHint: false })

interface Rpc { jsonrpc: '2.0'; id?: string | number | null; method: string; params?: Record<string, unknown> }
const ok = (id: Rpc['id'], result: unknown) => ({ jsonrpc: '2.0', id, result })
const fail = (id: Rpc['id'], code: number, message: string) => ({ jsonrpc: '2.0', id: id ?? null, error: { code, message } })

async function handle(msg: Rpc, ctx: ToolContext, access: ReturnType<typeof writeAccess>): Promise<object | null> {
  const isNotification = msg.id === undefined
  switch (msg.method) {
    case 'initialize': {
      const requested = String(msg.params?.protocolVersion ?? '')
      return ok(msg.id, {
        protocolVersion: SUPPORTED_VERSIONS.includes(requested) ? requested : SUPPORTED_VERSIONS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: SERVER_INFO,
        instructions: access.ok ? WRITE : READ_ONLY,
      })
    }
    case 'ping':
      return isNotification ? null : ok(msg.id, {})
    case 'tools/list':
      return ok(msg.id, {
        tools: [...READ_TOOLS, ...(access.ok ? WRITE_TOOLS : [])].map((t) => ({ name: t.name, title: t.title, description: t.description, inputSchema: t.inputSchema, annotations: annotations(t) })),
      })
    case 'tools/call': {
      const tool = [...READ_TOOLS, ...WRITE_TOOLS].find((t) => t.name === msg.params?.name)
      if (!tool) return fail(msg.id, -32602, `Unknown tool: ${String(msg.params?.name)}`)
      if (tool.write && !access.ok) return ok(msg.id, { content: [{ type: 'text', text: JSON.stringify({ error: access.why }) }], isError: true })
      try {
        const data = await tool.run((msg.params?.arguments as Record<string, unknown>) ?? {}, ctx)
        const isError = !!data && typeof data === 'object' && 'error' in data
        return ok(msg.id, { content: [{ type: 'text', text: JSON.stringify(data) }], isError })
      } catch (e) {
        return ok(msg.id, { content: [{ type: 'text', text: `Sanctuary error: ${(e as Error).message}` }], isError: true })
      }
    }
    default:
      if (isNotification || msg.method.startsWith('notifications/')) return null
      return fail(msg.id, -32601, `Method not found: ${msg.method}`)
  }
}

export async function handleMcpRequest(request: Request, env: Env, props?: McpProps): Promise<Response> {
  if (request.method !== 'POST') return new Response('Method Not Allowed', { status: 405, headers: { Allow: 'POST' } })
  let body: Rpc | Rpc[]
  try {
    body = await request.json()
  } catch {
    return Response.json(fail(null, -32700, 'Parse error'), { status: 400 })
  }
  // A connection belongs to a person; if they have since been switched off, it stops working.
  if (props?.personId) {
    const active = await env.DB.prepare('SELECT 1 FROM people WHERE id = ? AND active = 1').bind(props.personId).first()
    if (!active) return new Response('Forbidden', { status: 403 })
  }
  const ctx: ToolContext = { db: env.DB, personId: props?.personId ?? null, personName: props?.personName ?? null, clientName: props?.clientName ?? null }
  const access = writeAccess(env, props)
  const messages = Array.isArray(body) ? body : [body]
  const responses = (await Promise.all(messages.map((m) => handle(m, ctx, access)))).filter((r) => r !== null)
  if (responses.length === 0) return new Response(null, { status: 202 })
  return Response.json(Array.isArray(body) ? responses : responses[0])
}
