// Special items in a room or place that need attention (Paul, 13 Dec 2026): what happens to each one,
// typed straight into the list like the Tasks outline. Not an inventory: "Everything else" is a fine
// item. Details (notes, photos) open in the side panel.
import { useRef, useState, type KeyboardEvent } from 'react'
import type { Item, ItemOutcome } from '../../shared/types'
import { ITEM_OUTCOME_LABEL } from '../../shared/types'
import { api } from '../lib/api'
import { orNull, useForm } from '../lib/form'
import { NONE, save, useApp } from '../store/app'
import { EditPanel } from './Edit'
import { Icon } from './Icon'
import { Photos } from './Photos'
import { Field, Pill } from './ui'

const OUTCOMES = Object.keys(ITEM_OUTCOME_LABEL) as ItemOutcome[]
const OUTCOME_TONE: Record<ItemOutcome, 'muted' | 'accent' | 'warn' | 'danger' | 'ok' | 'trip'> = {
  undecided: 'warn', keep: 'ok', sell: 'accent', donate: 'trip', dump: 'danger', family: 'ok',
}

const patch = (item: Item, change: Partial<Item>) => save((force) => api.patch(`/items/${item.id}`, { ...change, version: item.version, force }))

const onKeys = (e: KeyboardEvent<HTMLInputElement>, done: (v: string | null) => void) => {
  if (e.key === 'Enter') { e.preventDefault(); done(e.currentTarget.value.trim()) }
  if (e.key === 'Escape') { e.preventDefault(); done(null) }
}

/** Counts by outcome, as pills. */
export function OutcomeCounts({ items }: { items: Item[] }) {
  if (!items.length) return null
  return (
    <span className="flex flex-wrap gap-1">
      {OUTCOMES.map((o) => {
        const n = items.filter((i) => i.outcome === o).length
        return n ? <Pill key={o} tone={OUTCOME_TONE[o]}>{n} {ITEM_OUTCOME_LABEL[o].toLowerCase()}</Pill> : null
      })}
    </span>
  )
}

function ItemRow({ item, showRoom, onDetails }: { item: Item; showRoom?: boolean; onDetails: () => void }) {
  const data = useApp((s) => s.data!)
  const [editing, setEditing] = useState(false)
  const finished = useRef(false)
  const area = data.areas.find((a) => a.id === item.area_id)
  const photos = data.photos.filter((p) => p.item_id === item.id).length
  const rename = (v: string | null) => {
    if (finished.current) return
    finished.current = true
    setEditing(false)
    if (v && v !== item.name) void patch(item, { name: v })
  }
  return (
    <li className="flex flex-wrap items-center gap-x-2 gap-y-1 px-3 py-1.5">
      <input type="checkbox" className="size-4 accent-[var(--color-accent)]" checked={!!item.done} onChange={(e) => void patch(item, { done: e.target.checked ? 1 : 0 })} aria-label={`${item.name} dealt with`} title="Dealt with" />
      <span className={`min-w-0 flex-1 basis-40 ${item.done ? 'text-muted line-through' : ''}`}>
        {editing ? (
          <input autoFocus className="field py-1" style={{ paddingLeft: 'calc(0.25rem - 1px)' }} defaultValue={item.name} maxLength={200} aria-label="Item name"
            onKeyDown={(e) => onKeys(e, rename)} onBlur={(e) => rename(e.currentTarget.value.trim())} />
        ) : (
          <button className="w-full cursor-text rounded px-1 py-1 text-left hover:bg-accent-soft" onClick={() => { finished.current = false; setEditing(true) }} title="Click to rename">
            {item.name}
            {showRoom && area && <span className="ml-2 text-note text-muted">{area.name}</span>}
          </button>
        )}
      </span>
      <select className="field py-1 text-sm" style={{ width: 'auto' }} value={item.outcome} onChange={(e) => void patch(item, { outcome: e.target.value as ItemOutcome, ...(e.target.value === 'family' ? {} : { taker_id: null }) })} aria-label="What happens to it">
        {OUTCOMES.map((o) => <option key={o} value={o}>{ITEM_OUTCOME_LABEL[o]}</option>)}
      </select>
      {item.outcome === 'family' && (
        <select className="field py-1 text-sm" style={{ width: 'auto' }} value={item.taker_id ?? ''} onChange={(e) => void patch(item, { taker_id: e.target.value ? Number(e.target.value) : null })} aria-label="Who takes it">
          <option value="">Who?</option>
          {data.people.filter((p) => p.active).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      )}
      <button className="flex items-center gap-1 rounded p-1 text-muted hover:bg-accent-soft hover:text-ink" onClick={onDetails} title="Notes and photos" aria-label="Notes and photos">
        {photos > 0 && <span className="text-label">{photos}</span>}
        <Icon name="details" className="size-4" />
      </button>
    </li>
  )
}

/** The items of one room, with inline add. */
export function RoomItems({ areaId }: { areaId: number }) {
  const all = useApp((s) => s.data?.items ?? NONE)
  const items = all.filter((i) => i.area_id === areaId)
  const [adding, setAdding] = useState(false)
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState<Item | null>(null)
  const add = async (input: HTMLInputElement, name: string) => {
    setBusy(true)
    await save(() => api.post('/items', { area_id: areaId, name, sort_order: (items.at(-1)?.sort_order ?? 0) + 10 }))
    setBusy(false)
    input.value = ''
    setTimeout(() => input.focus(), 0)
  }
  const current = open ? all.find((i) => i.id === open.id) ?? null : null
  return (
    <section className="card">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-3 py-2">
        <h2 className="text-lg font-semibold">Special items</h2>
        <OutcomeCounts items={items} />
      </div>
      {items.length > 0 ? (
        <ul className="divide-y divide-line">{items.map((i) => <ItemRow key={i.id} item={i} onDetails={() => setOpen(i)} />)}</ul>
      ) : (
        <p className="empty px-3 py-2">Only things that need attention, for example "Sofas: sell" or "Everything else: dump".</p>
      )}
      {adding ? (
        <div className="flex items-center gap-2 border-t border-line px-3 py-1.5">
          <Icon name="plus" className="size-4 shrink-0 text-muted" />
          <input autoFocus className="field py-1" placeholder="Item, then Enter (Escape to stop)" maxLength={200} disabled={busy} aria-label="New item"
            onKeyDown={(e) => { const input = e.currentTarget; onKeys(e, (v) => { if (v === null) setAdding(false); else if (v) void add(input, v) }) }}
            onBlur={(e) => { if (!e.currentTarget.value.trim()) setAdding(false) }} />
        </div>
      ) : (
        <button className="flex w-full items-center gap-2 border-t border-line px-3 py-2 text-left text-sm text-muted hover:bg-accent-soft hover:text-ink" onClick={() => setAdding(true)}>
          <Icon name="plus" className="size-4" /> Add an item
        </button>
      )}
      {current && <ItemEditor item={current} onClose={() => setOpen(null)} />}
    </section>
  )
}

/** Every item across the house that still needs dealing with, filtered by outcome (House page). */
export function ItemsOverview() {
  const data = useApp((s) => s.data!)
  const [show, setShow] = useState<ItemOutcome | 'all'>('all')
  const [open, setOpen] = useState<Item | null>(null)
  const order = new Map(data.areas.map((a) => [a.id, a.sort_order]))
  const pending = data.items.filter((i) => !i.done).sort((a, b) => (order.get(a.area_id) ?? 0) - (order.get(b.area_id) ?? 0) || a.sort_order - b.sort_order)
  if (!data.items.length) return null
  const list = show === 'all' ? pending : pending.filter((i) => i.outcome === show)
  const current = open ? data.items.find((i) => i.id === open.id) ?? null : null
  return (
    <section className="card">
      <div className="space-y-2 border-b border-line px-3 py-2">
        <h2 className="text-lg font-semibold">Special items to deal with</h2>
        <div className="flex w-fit flex-wrap rounded-lg border border-line bg-surface p-0.5">
          {(['all', ...OUTCOMES] as const).map((o) => {
            const n = o === 'all' ? pending.length : pending.filter((i) => i.outcome === o).length
            if (o !== 'all' && !n) return null
            return (
              <button key={o} onClick={() => setShow(o)} className={`rounded-md px-3 py-1.5 text-sm ${show === o ? 'bg-accent-soft font-semibold text-accent' : 'text-muted'}`}>
                {o === 'all' ? 'All' : ITEM_OUTCOME_LABEL[o]} <span className="text-label">{n}</span>
              </button>
            )
          })}
        </div>
      </div>
      {list.length ? <ul className="divide-y divide-line">{list.map((i) => <ItemRow key={i.id} item={i} showRoom onDetails={() => setOpen(i)} />)}</ul> : <p className="empty px-3 py-2">Nothing left to deal with.</p>}
      {current && <ItemEditor item={current} onClose={() => setOpen(null)} />}
    </section>
  )
}

function ItemEditor({ item, onClose }: { item: Item; onClose: () => void }) {
  const data = useApp((s) => s.data!)
  const { form, set } = useForm({ name: item.name, outcome: item.outcome, taker_id: String(item.taker_id ?? ''), notes: item.notes ?? '', area_id: String(item.area_id) })
  return (
    <EditPanel
      title={`Edit ${item.name}`}
      path="/items"
      record={item}
      valid={!!form.name.trim()}
      onClose={onClose}
      body={() => ({ name: form.name.trim(), outcome: form.outcome, taker_id: form.outcome === 'family' && form.taker_id ? Number(form.taker_id) : null, notes: orNull(form.notes), area_id: Number(form.area_id) })}
    >
      <Field label="Item"><input className="field" value={form.name} onChange={(e) => set('name', e.target.value)} /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="What happens to it">
          <select className="field" value={form.outcome} onChange={(e) => set('outcome', e.target.value as ItemOutcome)}>
            {OUTCOMES.map((o) => <option key={o} value={o}>{ITEM_OUTCOME_LABEL[o]}</option>)}
          </select>
        </Field>
        {form.outcome === 'family' ? (
          <Field label="Who takes it">
            <select className="field" value={form.taker_id} onChange={(e) => set('taker_id', e.target.value)}>
              <option value="">Not decided</option>
              {data.people.filter((p) => p.active).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </Field>
        ) : (
          <Field label="Room or place">
            <select className="field" value={form.area_id} onChange={(e) => set('area_id', e.target.value)}>
              {data.areas.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </Field>
        )}
      </div>
      <Field label="Notes"><textarea className="field min-h-20" value={form.notes} onChange={(e) => set('notes', e.target.value)} placeholder="Where it is, who might want it, a price idea" /></Field>
      <Photos itemId={item.id} title="Photos and files" />
    </EditPanel>
  )
}
