// The small kit every screen is built from. New screens reuse these rather than adding their own.
import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { useEffect } from 'react'
import type { Person } from '../../shared/types'
import { useConfirm } from '../lib/confirm'
import { NONE, useApp } from '../store/app'
import { Icon } from './Icon'
import { editorName } from '../lib/editors'
import { avatarUrl } from '../lib/api'

type Variant = 'primary' | 'plain' | 'danger' | 'quiet'
export function Button({ variant = 'plain', size = 'md', className = '', ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md' }) {
  const v = {
    primary: 'bg-accent text-on-accent border-accent hover:brightness-110',
    plain: 'bg-surface text-ink border-line hover:bg-accent-soft',
    danger: 'bg-surface text-danger border-line hover:bg-danger-soft',
    quiet: 'bg-transparent text-muted border-transparent hover:text-ink hover:bg-accent-soft',
  }[variant]
  const s = size === 'sm' ? 'px-2.5 py-1 text-sm' : 'px-3.5 py-2'
  return <button type="button" className={`inline-flex items-center justify-center gap-1.5 rounded-lg border font-semibold disabled:opacity-50 ${v} ${s} ${className}`} {...rest} />
}

export function Field({ label, children, className = '' }: { label: string; children: ReactNode; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="section-label mb-1 block">{label}</span>
      {children}
    </label>
  )
}

export function PageTitle({ title, sub, actions }: { title: string; sub?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-3xl font-semibold">{title}</h1>
        {sub && <p className="mt-1 text-muted">{sub}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  )
}

export function Pill({ children, tone = 'muted' }: { children: ReactNode; tone?: 'muted' | 'accent' | 'warn' | 'danger' | 'ok' | 'trip' }) {
  const t = {
    muted: 'bg-line/60 text-muted',
    accent: 'bg-accent-soft text-accent',
    warn: 'bg-warn-soft text-warn',
    danger: 'bg-danger-soft text-danger',
    ok: 'bg-ok-soft text-ok',
    trip: 'bg-trip-soft text-trip',
  }[tone]
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-label font-semibold whitespace-nowrap ${t}`}>{children}</span>
}

const COLOUR: Record<string, string> = { c0: 'bg-c0', c1: 'bg-c1', c2: 'bg-c2', c3: 'bg-c3', c4: 'bg-c4', c5: 'bg-c5', c6: 'bg-c6' }
export function Avatar({ person, size = 'sm' }: { person: (Pick<Person, 'name' | 'colour'> & Partial<Pick<Person, 'id' | 'avatar_at'>>) | undefined; size?: 'sm' | 'md' | 'lg' }) {
  if (!person) return null
  const s = size === 'sm' ? 'size-6 text-tiny' : size === 'md' ? 'size-8 text-label' : 'size-16 text-xl'
  if (person.avatar_at && person.id != null)
    return <img src={avatarUrl(person.id, person.avatar_at)} alt={person.name} title={person.name} className={`inline-block shrink-0 rounded-full object-cover ${s}`} />
  return (
    <span title={person.name} className={`inline-flex shrink-0 items-center justify-center rounded-full font-bold text-white ${COLOUR[person.colour] ?? 'bg-c1'} ${s}`}>
      {person.name.slice(0, 1)}
    </span>
  )
}

export function Owners({ ids, quiet = false }: { ids: number[]; quiet?: boolean }) {
  const people = useApp((s) => s.data?.people ?? NONE)
  if (!ids.length) return quiet ? null : <span className="text-note text-muted">nobody yet</span>
  return (
    <span className="inline-flex -space-x-1">
      {ids.map((id) => (
        <Avatar key={id} person={people.find((p) => p.id === id)} />
      ))}
    </span>
  )
}

/** Pick one or more people (task owners, who is on a trip). */
export function PeoplePicker({ value, onChange, single = false }: { value: number[]; onChange: (ids: number[]) => void; single?: boolean }) {
  const people = useApp((s) => s.data?.people ?? NONE).filter((p) => p.active)
  return (
    <div className="flex flex-wrap gap-1.5">
      {people.map((p) => {
        const on = value.includes(p.id)
        return (
          <button
            key={p.id}
            type="button"
            onClick={() => onChange(single ? (on ? [] : [p.id]) : on ? value.filter((v) => v !== p.id) : [...value, p.id])}
            className={`inline-flex items-center gap-1.5 rounded-full border py-0.5 pr-3 pl-0.5 text-sm ${on ? 'border-accent bg-accent-soft font-semibold' : 'border-line bg-field text-muted'}`}
          >
            <Avatar person={p} /> {p.name}
          </button>
        )
      })}
    </div>
  )
}

/** Side panel on the Mac, full screen sheet on the phone. */
export function Panel({ title, onClose, children, footer }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-ink/20" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="flex h-full w-full flex-col bg-surface shadow-2xl desk:w-[34rem] desk:rounded-l-2xl">
        <div className="flex items-center justify-between border-b border-line px-5 py-3">
          <h2 className="text-xl font-semibold">{title}</h2>
          <Button variant="quiet" size="sm" onClick={onClose} aria-label="Close">
            <Icon name="close" />
          </Button>
        </div>
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex flex-wrap items-center gap-2 border-t border-line px-5 py-3">{footer}</div>}
      </div>
    </div>
  )
}

export function ConfirmHost() {
  const ask = useConfirm((s) => s.ask)
  if (!ask) return null
  const done = (ok: boolean) => {
    useConfirm.setState({ ask: null })
    ask.resolve(ok)
  }
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-ink/30 p-6">
      <div className="card w-full max-w-sm p-5 shadow-2xl">
        <p className="mb-4">{ask.message}</p>
        <div className="flex justify-end gap-2">
          <Button onClick={() => done(false)}>Cancel</Button>
          <Button variant={ask.danger ? 'danger' : 'primary'} onClick={() => done(true)} autoFocus>
            {ask.confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  )
}

export function Toast() {
  const toast = useApp((s) => s.toast)
  if (!toast) return null
  return <div className="fixed bottom-24 left-1/2 z-50 -translate-x-1/2 rounded-full bg-ink px-4 py-2 text-sm text-surface shadow-lg desk:bottom-6">{toast}</div>
}

export function EditedBy({ by, at, of }: { by: number | null; at: string | null; of?: { type: string; id: number } }) {
  const data = useApp((s) => s.data)
  if (!at || !data) return null
  const who = editorName(data, by, of)
  return (
    <p className="text-label text-muted">
      Last changed by {who}, {new Date(at).toLocaleString('en-AU', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}
    </p>
  )
}
