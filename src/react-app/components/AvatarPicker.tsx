// A person's photo: add, change (with the position-and-zoom crop) or remove. Admin → Edit for anyone,
// Settings → Your photo for yourself.
import { useRef, useState } from 'react'
import type { Person } from '../../shared/types'
import { api } from '../lib/api'
import { confirmDialog } from '../lib/confirm'
import { save, useApp } from '../store/app'
import { AvatarCropper } from './AvatarCropper'
import { Avatar, Button } from './ui'

export function AvatarPicker({ person, self = false }: { person: Pick<Person, 'id' | 'name'>; self?: boolean }) {
  const live = useApp((s) => s.data?.people.find((p) => p.id === person.id))
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [picked, setPicked] = useState<File | null>(null)
  if (!live) return null
  const upload = async (blob: Blob) => {
    setPicked(null)
    setBusy(true)
    const body = new FormData()
    body.append('file', blob, 'avatar.jpg')
    await save(() => api.post(`/people/${person.id}/avatar`, body))
    setBusy(false)
  }
  const remove = async () => {
    if (!(await confirmDialog(self ? 'Remove your photo?' : `Remove ${person.name}'s photo?`, { confirmLabel: 'Remove', danger: true }))) return
    await save(() => api.del(`/people/${person.id}/avatar`))
  }
  return (
    <div className="flex items-center gap-3">
      <Avatar person={live} size="lg" />
      <input ref={input} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) setPicked(f) }} />
      <Button size="sm" onClick={() => input.current?.click()} disabled={busy}>{busy ? 'Saving…' : live.avatar_at ? 'Change photo' : 'Add photo'}</Button>
      {live.avatar_at && <Button size="sm" variant="quiet" onClick={() => void remove()} disabled={busy}>Remove</Button>}
      {picked && <AvatarCropper file={picked} onCancel={() => setPicked(null)} onDone={(b) => void upload(b)} />}
    </div>
  )
}
