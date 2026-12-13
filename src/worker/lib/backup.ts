// Nightly copy of every table to R2 as JSON (backups/YYYY-MM-DD.json), kept 60 days.
import type { Env } from '../env'

const TABLES = ['project', 'people', 'areas', 'trips', 'trip_people', 'contacts', 'tasks', 'task_owners', 'task_links', 'task_contacts', 'costs', 'photos', 'decisions', 'decision_agreements', 'doc_links', 'mcp_writes']

export async function saveBackup(env: Env) {
  const results = await env.DB.batch(TABLES.map((t) => env.DB.prepare(t === 'people' ? 'SELECT id, name, username, email, is_admin, active, colour FROM people' : `SELECT * FROM ${t}`)))
  const data = Object.fromEntries(TABLES.map((t, i) => [t, results[i].results]))
  const day = new Date().toISOString().slice(0, 10)
  await env.FILES.put(`backups/${day}.json`, JSON.stringify({ at: new Date().toISOString(), data }), { httpMetadata: { contentType: 'application/json' } })
  const old = await env.FILES.list({ prefix: 'backups/' })
  const cutoff = new Date(Date.now() - 60 * 86_400_000).toISOString().slice(0, 10)
  for (const o of old.objects) if (o.key.slice(8, 18) < cutoff) await env.FILES.delete(o.key)
}
