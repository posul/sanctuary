// Photos and PDFs. Stored in a private R2 bucket and only ever served through this signed-in route.
import { Hono } from 'hono'
import type { AppEnv } from '../env'
import { now } from '../db/rows'
import { clean } from '../db/validate'
import { idOf } from './crud'

export const photoRoutes = new Hono<AppEnv>()

const MAX_BYTES = 20 * 1024 * 1024
const TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'image/gif', 'application/pdf']

photoRoutes.post('/photos', async (c) => {
  const form = await c.req.formData()
  const file = form.get('file')
  if (!(file instanceof File)) return c.json({ error: 'No file.' }, 400)
  if (!TYPES.includes(file.type)) return c.json({ error: 'Only photos and PDFs can be added.' }, 400)
  if (file.size > MAX_BYTES) return c.json({ error: 'That file is over 20 MB.' }, 400)
  const fields: Record<string, unknown> = {}
  for (const k of ['note', 'area_id', 'task_id', 'cost_id', 'decision_id', 'item_id']) {
    const v = form.get(k)
    if (typeof v === 'string' && v !== '') fields[k] = v
  }
  const v = clean('photos', fields)
  if (!v.ok) return c.json({ error: v.error }, 400)
  // A photo of an item also belongs to the item's room, so it shows there too.
  if (v.data.item_id != null && v.data.area_id == null) {
    const item = await c.env.DB.prepare('SELECT area_id FROM items WHERE id = ?').bind(v.data.item_id).first<{ area_id: number }>()
    if (item) v.data.area_id = item.area_id
  }
  const key = `photos/${crypto.randomUUID()}`
  await c.env.FILES.put(key, file.stream(), { httpMetadata: { contentType: file.type } })
  const me = c.get('personId')
  const row = await c.env.DB.prepare(
    'INSERT INTO photos (r2_key, content_type, size, note, area_id, task_id, cost_id, decision_id, item_id, created_by, last_edited_by, last_edited_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id',
  )
    .bind(key, file.type, file.size, v.data.note ?? null, v.data.area_id ?? null, v.data.task_id ?? null, v.data.cost_id ?? null, v.data.decision_id ?? null, v.data.item_id ?? null, me, me, now())
    .first<{ id: number }>()
  return c.json({ id: row!.id }, 201)
})

photoRoutes.get('/photos/:id/raw', async (c) => {
  const id = idOf(c.req.param('id'))
  if (id === null) return c.json({ error: 'Bad id.' }, 400)
  const row = await c.env.DB.prepare('SELECT r2_key, content_type FROM photos WHERE id = ?').bind(id).first<{ r2_key: string; content_type: string }>()
  if (!row) return c.json({ error: 'Not found.' }, 404)
  const obj = await c.env.FILES.get(row.r2_key)
  if (!obj) return c.json({ error: 'File missing.' }, 404)
  return new Response(obj.body, {
    headers: {
      'Content-Type': row.content_type,
      'Cache-Control': 'private, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
      'Content-Disposition': 'inline',
    },
  })
})

photoRoutes.patch('/photos/:id', async (c) => {
  const id = idOf(c.req.param('id'))
  if (id === null) return c.json({ error: 'Bad id.' }, 400)
  const v = clean('photos', await c.req.json())
  if (!v.ok) return c.json({ error: v.error }, 400)
  const cols = Object.keys(v.data)
  if (cols.length) {
    await c.env.DB.prepare(`UPDATE photos SET ${cols.map((k) => `${k} = ?`).join(', ')}, last_edited_by = ?, last_edited_at = ? WHERE id = ?`)
      .bind(...cols.map((k) => v.data[k] ?? null), c.get('personId'), now(), id)
      .run()
  }
  return c.json({ ok: true })
})

photoRoutes.delete('/photos/:id', async (c) => {
  const id = idOf(c.req.param('id'))
  if (id === null) return c.json({ error: 'Bad id.' }, 400)
  const row = await c.env.DB.prepare('SELECT r2_key FROM photos WHERE id = ?').bind(id).first<{ r2_key: string }>()
  if (row) {
    await c.env.FILES.delete(row.r2_key)
    await c.env.DB.prepare('DELETE FROM photos WHERE id = ?').bind(id).run()
  }
  return c.json({ ok: true })
})
