// Admin → Claude: connections (with Disconnect) and the log of Claude's changes, with Undo.
import { Hono } from 'hono'
import type { AppEnv } from '../env'
import { requireAdmin } from '../lib/auth'
import { now } from '../db/rows'
import { idOf } from './crud'
import { MCP_USER_ID } from './mcpAuth'

export const claudeAdminRoutes = new Hono<AppEnv>()
claudeAdminRoutes.use('/admin/claude/*', requireAdmin())
claudeAdminRoutes.use('/admin/claude', requireAdmin())

claudeAdminRoutes.get('/admin/claude', async (c) => {
  const grants = await c.env.OAUTH_PROVIDER.listUserGrants(MCP_USER_ID)
  const writes = await c.env.DB.prepare('SELECT * FROM mcp_writes ORDER BY id DESC LIMIT 200').all()
  return c.json({
    url: `${new URL(c.req.url).origin}/mcp`,
    connections: grants.items.map((g) => {
      const m = g.metadata as { clientName?: string; connectedBy?: string; connectedAt?: string; canEdit?: boolean }
      return { id: g.id, client: m.clientName ?? g.clientId, person: m.connectedBy ?? null, connected_at: m.connectedAt ?? null, can_edit: !!m.canEdit }
    }),
    writes: writes.results,
  })
})

claudeAdminRoutes.delete('/admin/claude/:grantId', async (c) => {
  await c.env.OAUTH_PROVIDER.revokeGrant(c.req.param('grantId') ?? '', MCP_USER_ID)
  return c.json({ ok: true })
})

const TABLES: Record<string, string> = { task: 'tasks', cost: 'costs', contact: 'contacts', decision: 'decisions' }
const TASK_RESTORE = ['title', 'notes', 'status', 'category', 'priority', 'area_id', 'trip_id', 'parent_id', 'milestone', 'start_date', 'due_date', 'duration_days']

// Undo: an add is deleted; a task update has its earlier fields, owners and dependencies put back.
claudeAdminRoutes.post('/admin/claude/writes/:id/undo', async (c) => {
  const id = idOf(c.req.param('id'))
  if (id === null) return c.json({ error: 'Bad id.' }, 400)
  const w = await c.env.DB.prepare('SELECT * FROM mcp_writes WHERE id = ?').bind(id).first<{ target_type: string; target_id: number; before_json: string | null }>()
  if (!w) return c.json({ error: 'Not found.' }, 404)
  const table = TABLES[w.target_type]
  if (!table) return c.json({ error: 'Cannot undo this.' }, 400)
  const db = c.env.DB
  if (!w.before_json) {
    await db.prepare(`DELETE FROM ${table} WHERE id = ?`).bind(w.target_id).run()
  } else if (table === 'tasks') {
    const before = JSON.parse(w.before_json) as Record<string, unknown> & { owners: number[]; depends_on: number[] }
    await db.batch([
      db.prepare(`UPDATE tasks SET ${TASK_RESTORE.map((f) => `${f} = ?`).join(', ')}, version = version + 1, last_edited_by = ?, last_edited_at = ? WHERE id = ?`)
        .bind(...TASK_RESTORE.map((f) => before[f] ?? null), c.get('personId'), now(), w.target_id),
      db.prepare('DELETE FROM task_owners WHERE task_id = ?').bind(w.target_id),
      ...before.owners.map((p) => db.prepare('INSERT OR IGNORE INTO task_owners (task_id, person_id) VALUES (?, ?)').bind(w.target_id, p)),
      db.prepare('DELETE FROM task_links WHERE task_id = ?').bind(w.target_id),
      ...before.depends_on.map((d) => db.prepare('INSERT OR IGNORE INTO task_links (task_id, depends_on_id) VALUES (?, ?)').bind(w.target_id, d)),
    ])
  } else {
    return c.json({ error: 'Cannot undo this.' }, 400)
  }
  await db.prepare("UPDATE mcp_writes SET tool = tool || ' (undone)' WHERE id = ?").bind(id).run()
  return c.json({ ok: true })
})
