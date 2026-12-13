// The one way to add, show, annotate and remove photos (and PDFs) anywhere in the app.
// <Photos areaId=… /> or taskId, costId (receipts) or decisionId (evidence): the strip shows what belongs there,
// and "Add files" (photos or PDFs) files new ones there. Each photo has a note and can belong to a room and a task.
import { useEffect, useRef, useState } from 'react'
import type { Photo } from '../../shared/types'
import { api, photoUrl } from '../lib/api'
import { confirmDialog } from '../lib/confirm'
import { NONE, save, useApp } from '../store/app'
import { Icon } from './Icon'
import { Button, EditedBy, Field } from './ui'

interface Where { areaId?: number | null; taskId?: number | null; costId?: number | null; decisionId?: number | null; itemId?: number | null }

const isPdf = (type: string) => type === 'application/pdf'

/** Phone photos are often 4-8 MB; send at most 2400px JPEG. PDFs and small files go as they are. */
async function shrink(file: File): Promise<Blob> {
  if (!file.type.startsWith('image/') || file.size < 1_500_000) return file
  try {
    const bmp = await createImageBitmap(file)
    const scale = Math.min(1, 2400 / Math.max(bmp.width, bmp.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(bmp.width * scale)
    canvas.height = Math.round(bmp.height * scale)
    canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height)
    return await new Promise((res) => canvas.toBlob((b) => res(b ?? file), 'image/jpeg', 0.85))
  } catch {
    return file
  }
}

interface Pending { file: File; url: string; note: string }

function Adder({ where, onClose }: { where: Where; onClose: () => void }) {
  const [items, setItems] = useState<Pending[]>([])
  const [areaId, setAreaId] = useState<number | null>(where.areaId ?? null)
  const [taskId, setTaskId] = useState<number | null>(where.taskId ?? null)
  const [busy, setBusy] = useState(false)
  const [over, setOver] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const data = useApp((s) => s.data!)

  const add = (files: FileList | File[]) =>
    setItems((cur) => [
      ...cur,
      ...[...files].filter((f) => f.type.startsWith('image/') || isPdf(f.type)).map((file) => ({ file, url: URL.createObjectURL(file), note: '' })),
    ])

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => e.clipboardData?.files.length && add(e.clipboardData.files)
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [])

  const upload = async () => {
    setBusy(true)
    for (const it of items) {
      const body = new FormData()
      const blob = await shrink(it.file)
      body.append('file', blob, it.file.name)
      if (it.note.trim()) body.append('note', it.note.trim())
      if (areaId) body.append('area_id', String(areaId))
      if (taskId) body.append('task_id', String(taskId))
      if (where.costId) body.append('cost_id', String(where.costId))
      if (where.decisionId) body.append('decision_id', String(where.decisionId))
      if (where.itemId) body.append('item_id', String(where.itemId))
      const ok = await save(() => api.post('/photos', body))
      if (ok === null) break
    }
    setBusy(false)
    onClose()
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-ink/30 p-4" onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <div className="card flex max-h-[90vh] w-full max-w-2xl flex-col shadow-2xl">
        <div className="flex items-center justify-between border-b border-line px-5 py-3">
          <h2 className="text-xl font-semibold">Add files</h2>
          <Button variant="quiet" size="sm" onClick={onClose} disabled={busy} aria-label="Close">
            <Icon name="close" />
          </Button>
        </div>
        <div className="space-y-4 overflow-y-auto px-5 py-4">
          <div
            onDragOver={(e) => (e.preventDefault(), setOver(true))}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => (e.preventDefault(), setOver(false), add(e.dataTransfer.files))}
            className={`flex flex-col items-center gap-2 rounded-xl border-2 border-dashed p-6 text-center ${over ? 'border-accent bg-accent-soft' : 'border-line'}`}
          >
            <Icon name="camera" className="size-8 text-muted" />
            <p className="text-muted">
              <span className="hidden desk:inline">Drop photos or PDFs here, paste them, or </span>
              <span className="desk:hidden">Take a photo or </span>
            </p>
            <Button variant="primary" onClick={() => input.current?.click()}>
              Choose files
            </Button>
            <input ref={input} type="file" accept="image/*,application/pdf" multiple hidden onChange={(e) => e.target.files && add(e.target.files)} />
          </div>
          {items.length > 0 && (
            <>
              <div className="grid gap-3 desk:grid-cols-2">
                <Field label="Room or place">
                  <select className="field" value={areaId ?? ''} onChange={(e) => setAreaId(e.target.value ? Number(e.target.value) : null)}>
                    <option value="">None</option>
                    {data.areas.map((a) => (
                      <option key={a.id} value={a.id}>{a.name}</option>
                    ))}
                  </select>
                </Field>
                <Field label="Task">
                  <select className="field" value={taskId ?? ''} onChange={(e) => setTaskId(e.target.value ? Number(e.target.value) : null)}>
                    <option value="">None</option>
                    {data.tasks.filter((t) => t.state !== 'rejected').map((t) => (
                      <option key={t.id} value={t.id}>{t.title}</option>
                    ))}
                  </select>
                </Field>
              </div>
              <ul className="space-y-3">
                {items.map((it, i) => (
                  <li key={it.url} className="flex gap-3">
                    {isPdf(it.file.type) ? (
                      <div className="grid size-20 shrink-0 place-items-center rounded-lg border border-line bg-field"><Icon name="file" className="size-8 text-muted" /></div>
                    ) : (
                      <img src={it.url} alt="" className="size-20 shrink-0 rounded-lg object-cover" />
                    )}
                    <textarea
                      className="field min-h-20"
                      placeholder="Note (what is this?)"
                      value={it.note}
                      onChange={(e) => setItems((cur) => cur.map((x, j) => (j === i ? { ...x, note: e.target.value } : x)))}
                    />
                    <Button variant="quiet" size="sm" onClick={() => setItems((cur) => cur.filter((_, j) => j !== i))} aria-label="Remove">
                      <Icon name="close" />
                    </Button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
        <div className="flex justify-end gap-2 border-t border-line px-5 py-3">
          <Button onClick={onClose} disabled={busy}>Cancel</Button>
          <Button variant="primary" onClick={upload} disabled={busy || !items.length}>
            {busy ? 'Uploading…' : `Add ${items.length || ''} ${items.length === 1 ? 'file' : 'files'}`}
          </Button>
        </div>
      </div>
    </div>
  )
}

function Viewer({ photo, list, onClose, onMove }: { photo: Photo; list: Photo[]; onClose: () => void; onMove: (p: Photo) => void }) {
  const data = useApp((s) => s.data!)
  const [note, setNote] = useState(photo.note ?? '')
  useEffect(() => setNote(photo.note ?? ''), [photo])
  const i = list.findIndex((p) => p.id === photo.id)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).tagName === 'TEXTAREA') return
      if (e.key === 'Escape') onClose()
      if (e.key === 'ArrowRight' && list[i + 1]) onMove(list[i + 1])
      if (e.key === 'ArrowLeft' && i > 0) onMove(list[i - 1])
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [i, list, onClose, onMove])
  const patch = (p: Record<string, unknown>) => save(() => api.patch(`/photos/${photo.id}`, p))
  const remove = async () => {
    if (!(await confirmDialog('Delete this photo for everyone?', { confirmLabel: 'Delete', danger: true }))) return
    await save(() => api.del(`/photos/${photo.id}`))
    onClose()
  }
  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-ink/90 desk:flex-row" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="relative flex flex-1 items-center justify-center p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
        {isPdf(photo.content_type) ? (
          <a href={photoUrl(photo.id)} target="_blank" rel="noopener noreferrer" className="card flex flex-col items-center gap-2 p-8">
            <Icon name="file" className="size-12 text-muted" />
            Open the PDF
          </a>
        ) : (
          <img src={photoUrl(photo.id)} alt={photo.note ?? ''} className="max-h-full max-w-full rounded-lg object-contain" />
        )}
        {i > 0 && <button className="absolute left-2 rounded-full bg-surface/80 p-2" onClick={() => onMove(list[i - 1])} aria-label="Previous"><Icon name="chevron" className="size-5 rotate-180" /></button>}
        {list[i + 1] && <button className="absolute right-2 rounded-full bg-surface/80 p-2" onClick={() => onMove(list[i + 1])} aria-label="Next"><Icon name="chevron" className="size-5" /></button>}
      </div>
      <div className="w-full space-y-3 bg-surface p-4 desk:w-80">
        <div className="flex justify-between">
          <span className="section-label">Photo {i + 1} of {list.length}</span>
          <Button variant="quiet" size="sm" onClick={onClose} aria-label="Close"><Icon name="close" /></Button>
        </div>
        <Field label="Note">
          <textarea className="field min-h-24" value={note} onChange={(e) => setNote(e.target.value)} onBlur={() => note !== (photo.note ?? '') && patch({ note })} />
        </Field>
        <Field label="Room or place">
          <select className="field" value={photo.area_id ?? ''} onChange={(e) => patch({ area_id: e.target.value ? Number(e.target.value) : null })}>
            <option value="">None</option>
            {data.areas.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </Field>
        {photo.area_id != null && data.items.some((it) => it.area_id === photo.area_id) && (
          <Field label="Item">
            <select className="field" value={photo.item_id ?? ''} onChange={(e) => patch({ item_id: e.target.value ? Number(e.target.value) : null })}>
              <option value="">None</option>
              {data.items.filter((it) => it.area_id === photo.area_id).map((it) => <option key={it.id} value={it.id}>{it.name}</option>)}
            </select>
          </Field>
        )}
        <Field label="Task">
          <select className="field" value={photo.task_id ?? ''} onChange={(e) => patch({ task_id: e.target.value ? Number(e.target.value) : null })}>
            <option value="">None</option>
            {data.tasks.filter((t) => t.state !== 'rejected').map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
          </select>
        </Field>
        <EditedBy by={photo.last_edited_by} at={photo.last_edited_at} of={{ type: 'photo', id: photo.id }} />
        <div className="flex gap-2">
          <a className="link text-sm" href={photoUrl(photo.id)} target="_blank" rel="noopener noreferrer">Open full size</a>
          <span className="flex-1" />
          <Button variant="danger" size="sm" onClick={remove}><Icon name="trash" className="size-4" /> Delete</Button>
        </div>
      </div>
    </div>
  )
}

export function PhotoGrid({ photos, size = 'md' }: { photos: Photo[]; size?: 'sm' | 'md' }) {
  const [open, setOpen] = useState<Photo | null>(null)
  const current = open ? (photos.find((p) => p.id === open.id) ?? null) : null
  if (!photos.length) return null
  const tile = size === 'sm' ? 'size-16' : 'size-28'
  return (
    <>
      <ul className="flex flex-wrap gap-2">
        {photos.map((p) => (
          <li key={p.id} className={size === 'sm' ? 'w-16' : 'w-28 max-w-28'}>
            <button type="button" onClick={() => setOpen(p)} className={`block overflow-hidden rounded-lg border border-line bg-field ${tile}`}>
              {isPdf(p.content_type) ? (
                <span className="grid size-full place-items-center"><Icon name="file" className="size-8 text-muted" /></span>
              ) : (
                <img src={photoUrl(p.id)} alt={p.note ?? ''} loading="lazy" className="size-full object-cover" />
              )}
            </button>
            {size === 'md' && p.note && <p className="mt-1 line-clamp-2 text-label text-muted">{p.note}</p>}
          </li>
        ))}
      </ul>
      {current && <Viewer photo={current} list={photos} onClose={() => setOpen(null)} onMove={setOpen} />}
    </>
  )
}

/** Strip + Add button for one place in the app. */
export function Photos({ areaId, taskId, costId, decisionId, itemId, title = 'Photos and files', addLabel = 'Add files', empty = 'No photos or files yet.' }: Where & { title?: string; addLabel?: string; empty?: string }) {
  const photos = useApp((s) => s.data?.photos ?? NONE)
  const [adding, setAdding] = useState(false)
  const mine = photos.filter(
    (p) => (areaId != null && p.area_id === areaId) || (taskId != null && p.task_id === taskId) || (costId != null && p.cost_id === costId) || (decisionId != null && p.decision_id === decisionId) || (itemId != null && p.item_id === itemId),
  )
  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="section-label">{title}</span>
        <Button size="sm" onClick={() => setAdding(true)}><Icon name="camera" className="size-4" /> {addLabel}</Button>
      </div>
      {mine.length ? <PhotoGrid photos={mine} /> : <p className="empty">{empty}</p>}
      {adding && <Adder where={{ areaId, taskId, costId, decisionId, itemId }} onClose={() => setAdding(false)} />}
    </section>
  )
}

export function AddPhotosButton(props: Where & { label?: string }) {
  const [adding, setAdding] = useState(false)
  return (
    <>
      <Button onClick={() => setAdding(true)}><Icon name="camera" className="size-4" /> {props.label ?? 'Add files'}</Button>
      {adding && <Adder where={props} onClose={() => setAdding(false)} />}
    </>
  )
}
