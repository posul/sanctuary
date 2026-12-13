import { useEffect, useRef, useState } from 'react'
import type { Person } from '../../shared/types'
import { isUsername } from '../../shared/types'
import { Avatar, Button, Field, PageTitle, Panel, Pill } from '../components/ui'
import { api } from '../lib/api'
import { confirmDialog } from '../lib/confirm'
import { fmtStamp } from '../lib/format'
import { save, useApp } from '../store/app'

interface ClaudeInfo {
  url: string
  connections: { id: string; client: string; person: string | null; connected_at: string | null; can_edit: boolean }[]
  writes: { id: number; at: string; tool: string; target_type: string; target_id: number | null; after_json: string | null; client_name: string | null }[]
}

export function Admin() {
  const data = useApp((s) => s.data!)
  const [editing, setEditing] = useState<Person | 'new' | null>(null)
  if (!data.me.is_admin) return <p className="empty">Only an admin can see this page.</p>
  const people = data.people
  return (
    <div className="space-y-6">
      <PageTitle title="Admin" sub="People who can sign in (they are also the task owners), and Claude's access." actions={<Button variant="primary" onClick={() => setEditing('new')}>Add person</Button>} />
      <section className="card divide-y divide-line">
        {people.map((p) => (
          <div key={p.id} className="flex flex-wrap items-center gap-3 px-3 py-2.5">
            <Avatar person={p} size="md" />
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">{p.name}</span>
              <span className="block text-note text-muted">{p.username}{p.email ? ` · ${p.email}` : ''}</span>
            </span>
            {!!p.is_admin && <Pill tone="accent">Admin</Pill>}
            {!p.active && <Pill tone="danger">Switched off</Pill>}
            <Button size="sm" onClick={() => setEditing(p)}>Edit</Button>
          </div>
        ))}
      </section>
      <p className="text-note text-muted">Their email is the one Cloudflare Access sends sign-in codes to. Add it to the Access policy too (see SETUP.md).</p>
      <ClaudeSection />
      {editing && <PersonEditor person={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  )
}

function PersonEditor({ person, onClose }: { person: Person | null; onClose: () => void }) {
  const me = useApp((s) => s.data!.me)
  const [f, setF] = useState({ name: person?.name ?? '', username: person?.username ?? '', email: person?.email ?? '', password: '', is_admin: !!person?.is_admin, active: person ? !!person.active : true })
  const self = person?.id === me.id
  const submit = async () => {
    const body = person
      ? { name: f.name.trim(), email: f.email.trim() || null, is_admin: f.is_admin, active: f.active, ...(f.password ? { password: f.password } : {}) }
      : { name: f.name.trim(), username: f.username.trim().toLowerCase(), email: f.email.trim() || null, password: f.password, is_admin: f.is_admin }
    const ok = await save(() => (person ? api.patch(`/admin/people/${person.id}`, body) : api.post('/admin/people', body)))
    if (ok) onClose()
  }
  const remove = async () => {
    if (!person || !(await confirmDialog(`Delete ${person.name}? They can no longer sign in, and they come off any tasks and trips they were on. To keep their history, switch them off instead.`, { confirmLabel: 'Delete', danger: true }))) return
    if (await save(() => api.del(`/admin/people/${person.id}`))) onClose()
  }
  const valid = !!f.name.trim() && (person ? !f.password || f.password.length >= 12 : isUsername(f.username.trim().toLowerCase()) && f.password.length >= 12)
  return (
    <Panel title={person ? `Edit ${person.name}` : 'Add person'} onClose={onClose} footer={<><Button variant="primary" disabled={!valid} onClick={() => void submit()}>{person ? 'Save' : 'Add'}</Button><Button onClick={onClose}>Cancel</Button>{person && !self && <Button variant="danger" className="ml-auto" onClick={() => void remove()}>Delete</Button>}</>}>
      {person && <AvatarPicker person={person} />}
      <Field label="Name"><input className="field" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} autoFocus /></Field>
      <Field label="Username (a short name or their email)">
        <input className="field" autoCapitalize="none" value={f.username} disabled={!!person} onChange={(e) => setF({ ...f, username: e.target.value })} />
      </Field>
      <Field label="Email (for Cloudflare Access)"><input className="field" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
      <Field label={person ? 'New password (leave empty to keep theirs)' : 'Starting password'}>
        <input className="field" type="text" autoComplete="off" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
      </Field>
      <p className="text-note text-muted">At least 12 characters. Send it to them privately; they can change it in Settings. A reset signs them out everywhere.</p>
      <label className="flex items-center gap-2"><input type="checkbox" checked={f.is_admin} disabled={self} onChange={(e) => setF({ ...f, is_admin: e.target.checked })} /> Admin (can add people and manage Claude)</label>
      {person && <label className="flex items-center gap-2"><input type="checkbox" checked={f.active} disabled={self} onChange={(e) => setF({ ...f, active: e.target.checked })} /> Can sign in</label>}
    </Panel>
  )
}

/** A square photo for the person, made in the browser (256px JPEG) so it stays small. */
async function squareJpeg(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file)
  const side = Math.min(bmp.width, bmp.height)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  canvas.getContext('2d')!.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, 256, 256)
  return await new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('Could not read that photo.'))), 'image/jpeg', 0.88))
}

function AvatarPicker({ person }: { person: Person }) {
  const live = useApp((s) => s.data?.people.find((p) => p.id === person.id)) ?? person
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const choose = async (file: File | undefined) => {
    if (!file) return
    setBusy(true)
    try {
      const body = new FormData()
      body.append('file', await squareJpeg(file), 'avatar.jpg')
      await save(() => api.post(`/admin/people/${person.id}/avatar`, body))
    } catch (e) {
      useApp.getState().say((e as Error).message)
    }
    setBusy(false)
    if (input.current) input.current.value = ''
  }
  const remove = async () => {
    if (!(await confirmDialog(`Remove ${person.name}'s photo?`, { confirmLabel: 'Remove', danger: true }))) return
    await save(() => api.del(`/admin/people/${person.id}/avatar`))
  }
  return (
    <div className="flex items-center gap-3">
      <Avatar person={live} size="lg" />
      <input ref={input} type="file" accept="image/*" hidden onChange={(e) => void choose(e.target.files?.[0])} />
      <Button size="sm" onClick={() => input.current?.click()} disabled={busy}>{busy ? 'Saving…' : live.avatar_at ? 'Change photo' : 'Add photo'}</Button>
      {live.avatar_at && <Button size="sm" variant="quiet" onClick={() => void remove()} disabled={busy}>Remove</Button>}
    </div>
  )
}

function ClaudeSection() {
  const [info, setInfo] = useState<ClaudeInfo | null>(null)
  const [error, setError] = useState('')
  const load = () => api.get<ClaudeInfo>('/admin/claude').then(setInfo, (e: Error) => setError(e.message))
  useEffect(() => { void load() }, [])
  const revoke = async (id: string) => {
    if (!(await confirmDialog('Disconnect this Claude connection? It will need to sign in again.', { confirmLabel: 'Disconnect', danger: true }))) return
    if (await save(() => api.del(`/admin/claude/${encodeURIComponent(id)}`))) void load()
  }
  const undo = async (id: number) => {
    if (!(await confirmDialog('Undo this change by Claude?', { confirmLabel: 'Undo' }))) return
    if (await save(() => api.post(`/admin/claude/writes/${id}/undo`))) void load()
  }
  const label = (json: string | null) => {
    try { const o = JSON.parse(json ?? '{}') as { title?: string; name?: string }; return o.title ?? o.name ?? '' } catch { return '' }
  }
  return (
    <section className="space-y-3">
      <h2 className="text-xl font-semibold">Claude</h2>
      {error && <p className="text-sm text-danger">{error}</p>}
      {!info ? <p className="empty">Loading Claude connections…</p> : (
        <>
          <p className="text-sm">Connector address: <code className="rounded bg-accent-soft px-1.5">{info.url}</code></p>
          <div className="card divide-y divide-line">
            {info.connections.length ? info.connections.map((c) => (
              <div key={c.id} className="flex flex-wrap items-center gap-3 px-3 py-2.5">
                <span className="min-w-0 flex-1"><span className="block font-semibold">{c.client}</span><span className="text-note text-muted">Connected by {c.person ?? 'someone'}{c.connected_at ? `, ${fmtStamp(c.connected_at)}` : ''}</span></span>
                <Pill tone={c.can_edit ? 'warn' : 'muted'}>{c.can_edit ? 'Can make changes' : 'Read only'}</Pill>
                <Button size="sm" variant="danger" onClick={() => void revoke(c.id)}>Disconnect</Button>
              </div>
            )) : <p className="empty px-3 py-2">No Claude connections.</p>}
          </div>
          <h3 className="section-label pt-2">Changes Claude made</h3>
          <div className="card divide-y divide-line">
            {info.writes.length ? info.writes.map((w) => (
              <div key={w.id} className="flex flex-wrap items-center gap-3 px-3 py-2 text-sm">
                <span className="w-32 shrink-0 text-muted">{fmtStamp(w.at)}</span>
                <span className="min-w-0 flex-1"><strong>{w.tool.replace(/_/g, ' ')}</strong> {label(w.after_json)}</span>
                {!w.tool.endsWith('(undone)') && ['task', 'cost', 'contact', 'decision'].includes(w.target_type) && <Button size="sm" onClick={() => void undo(w.id)}>Undo</Button>}
              </div>
            )) : <p className="empty px-3 py-2">Claude has not changed anything.</p>}
          </div>
        </>
      )}
    </section>
  )
}
