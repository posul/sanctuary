import { useState } from 'react'
import type { Cost, RepaidBy } from '../../shared/types'
import { REPAID_LABEL, TAX_CATEGORIES } from '../../shared/types'
import { EditPanel } from '../components/Edit'
import { idOrNull, orNull, useForm } from '../lib/form'
import { Icon } from '../components/Icon'
import { Photos } from '../components/Photos'
import { Avatar, Button, Field, PageTitle, Pill } from '../components/ui'
import { api } from '../lib/api'
import { fmtDate, money, todayIso } from '../lib/format'
import { save, useApp } from '../store/app'
import { DateInput } from '../components/DateInput'
import { followOn } from '../../shared/dates'
import { contactOptions } from '../lib/contacts'

/** Australian financial year a date falls in, named by the year it ends: 2026-12-13 → 2027. */
const fy = (iso: string) => (Number(iso.slice(5, 7)) >= 7 ? Number(iso.slice(0, 4)) + 1 : Number(iso.slice(0, 4)))
const fyLabel = (y: number) => `FY ${y - 1}–${String(y).slice(2)}`
const owes = (c: Cost) => (c.repaid_by === 'mum_estate' || c.repaid_by === 'future_rent') && !c.reimbursed_on

export function Costs() {
  const data = useApp((s) => s.data!)
  const [editing, setEditing] = useState<Cost | 'new' | null>(null)
  const years = [...new Set(data.costs.map((c) => fy(c.date)))].sort().reverse()
  const [year, setYear] = useState<number | 'all'>('all')
  const costs = data.costs.filter((c) => year === 'all' || fy(c.date) === year).sort((a, b) => b.date.localeCompare(a.date))
  const total = costs.reduce((n, c) => n + c.amount_cents, 0)
  const byTax = TAX_CATEGORIES.map((t) => ({ t, n: costs.filter((c) => c.tax_category === t).reduce((s, c) => s + c.amount_cents, 0) })).filter((x) => x.n)
  const owed = data.costs.filter(owes)
  const owedBy = data.people.map((p) => ({ p, n: owed.filter((c) => c.paid_by === p.id).reduce((s, c) => s + c.amount_cents, 0) })).filter((x) => x.n)
  const name = (id: number | null) => data.people.find((p) => p.id === id)?.name ?? ''

  const csv = () => {
    const q = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`
    const rows = [
      ['Date', 'What', 'Amount (AUD)', 'Tax category', 'Paid to', 'Paid by', 'Repaid by', 'Reimbursed on', 'Notes'],
      ...costs.map((c) => [c.date, c.title, (c.amount_cents / 100).toFixed(2), c.tax_category, data.contacts.find((x) => x.id === c.contact_id)?.name ?? '', name(c.paid_by), REPAID_LABEL[c.repaid_by], c.reimbursed_on ?? '', c.notes ?? '']),
    ]
    const blob = new Blob([rows.map((r) => r.map(q).join(',')).join('\r\n')], { type: 'text/csv' })
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `sanctuary-costs-${year === 'all' ? 'all' : fyLabel(year).replace(/\W+/g, '-')}.csv` })
    a.click()
    URL.revokeObjectURL(a.href)
  }
  const markRepaid = (c: Cost) => save((force) => api.patch(`/costs/${c.id}`, { reimbursed_on: todayIso(), version: c.version, force }))

  return (
    <div className="space-y-5">
      <PageTitle
        title="Costs"
        sub="Who paid, how they get it back, and the tax category for the accountant."
        actions={
          <>
            <Button onClick={csv} disabled={!costs.length}>Export CSV</Button>
            <Button variant="primary" onClick={() => setEditing('new')}><Icon name="plus" className="size-4" /> Add cost</Button>
          </>
        }
      />
      <div className="flex flex-wrap gap-1.5">
        {(['all', ...years] as const).map((y) => (
          <button key={y} onClick={() => setYear(y)} className={`rounded-full border px-3 py-1 text-sm ${year === y ? 'border-accent bg-accent-soft font-semibold text-accent' : 'border-line bg-field text-muted'}`}>
            {y === 'all' ? 'All years' : fyLabel(y)}
          </button>
        ))}
      </div>
      <div className="grid gap-3 desk:grid-cols-3">
        <div className="card p-4"><p className="section-label">Total</p><p className="text-3xl font-semibold tabular-nums">{money(total)}</p><p className="text-note text-muted">{costs.length} cost{costs.length === 1 ? '' : 's'}</p></div>
        <div className="card p-4 desk:col-span-2">
          <p className="section-label mb-2">To be reimbursed</p>
          {owedBy.length ? (
            <ul className="space-y-1">{owedBy.map(({ p, n }) => <li key={p.id} className="flex items-center gap-2"><Avatar person={p} /> {p.name} is owed <strong className="tabular-nums">{money(n)}</strong></li>)}</ul>
          ) : <p className="empty">Nobody is owed anything.</p>}
        </div>
      </div>
      <div className="grid gap-5 desk:grid-cols-[3fr_1fr]">
        <section className="card overflow-x-auto">
          {costs.length ? (
            <table className="w-full text-sm">
              <thead><tr className="border-b border-line text-left"><th className="section-label px-3 py-2">Date</th><th className="section-label px-3 py-2">What</th><th className="section-label px-3 py-2 text-right">Amount</th><th className="section-label hidden px-3 py-2 desk:table-cell">Paid by</th><th className="section-label hidden px-3 py-2 desk:table-cell">Repaid</th></tr></thead>
              <tbody className="divide-y divide-line">
                {costs.map((c) => (
                  <tr key={c.id} className="cursor-pointer hover:bg-accent-soft" onClick={() => setEditing(c)}>
                    <td className="px-3 py-2 whitespace-nowrap text-muted">{fmtDate(c.date)}</td>
                    <td className="px-3 py-2">{c.title}<span className="block text-note text-muted">{c.tax_category}{c.contact_id ? ` · paid to ${data.contacts.find((x) => x.id === c.contact_id)?.name ?? ''}` : ''}</span></td>
                    <td className="px-3 py-2 text-right tabular-nums">{money(c.amount_cents)}</td>
                    <td className="hidden px-3 py-2 desk:table-cell">{name(c.paid_by)}</td>
                    <td className="hidden px-3 py-2 desk:table-cell" onClick={(e) => owes(c) && e.stopPropagation()}>
                      {c.reimbursed_on ? <Pill tone="ok">Repaid {fmtDate(c.reimbursed_on)}</Pill> : owes(c) ? <Button size="sm" onClick={() => void markRepaid(c)}>Mark repaid</Button> : <span className="text-note text-muted">{REPAID_LABEL[c.repaid_by]}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <p className="empty p-3">No costs yet.</p>}
        </section>
        <section className="card space-y-2 p-4">
          <h2 className="section-label">By tax category</h2>
          {byTax.length ? <ul className="space-y-1 text-sm">{byTax.map(({ t, n }) => <li key={t} className="flex justify-between gap-2"><span>{t}</span><span className="tabular-nums">{money(n)}</span></li>)}</ul> : <p className="empty">Nothing yet.</p>}
          <p className="pt-2 text-note text-muted">Categories are a first guess. Ask the accountant how they apply: costs are treated differently for tax if the house is sold (capital gains) than if it is rented (rental deductions).</p>
        </section>
      </div>
      {editing && <CostEditor cost={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  )
}

export function CostEditor({ cost, onClose, defaults = {} }: { cost: Cost | null; onClose: () => void; defaults?: Partial<Cost> }) {
  const data = useApp((s) => s.data!)
  const init = { ...defaults, ...cost }
  const { form, set, setForm } = useForm({
    title: init.title ?? '',
    amount: init.amount_cents != null ? (init.amount_cents / 100).toFixed(2) : '',
    date: init.date ?? todayIso(),
    paid_by: String(init.paid_by ?? data.me.id),
    repaid_by: (init.repaid_by ?? 'not_set') as RepaidBy,
    reimbursed_on: init.reimbursed_on ?? '',
    tax_category: init.tax_category ?? 'Repairs and maintenance',
    task_id: String(init.task_id ?? ''),
    trip_id: String(init.trip_id ?? ''),
    contact_id: String(init.contact_id ?? ''),
    notes: init.notes ?? '',
  })
  const cents = Math.round(Number(form.amount.replace(/[$,\s]/g, '')) * 100)
  const valid = !!form.title.trim() && Number.isFinite(cents) && cents >= 0 && !!form.amount.trim() && !!form.date
  const tasks = data.tasks.filter((t) => t.state === 'active')
  return (
    <EditPanel
      title={cost ? `Edit ${cost.title}` : 'Add cost'}
      path="/costs"
      record={cost}
      valid={valid}
      onClose={onClose}
      body={() => ({
        title: form.title.trim(), amount_cents: cents, date: form.date, paid_by: idOrNull(form.paid_by), repaid_by: form.repaid_by,
        reimbursed_on: form.reimbursed_on || null, tax_category: form.tax_category, task_id: idOrNull(form.task_id), trip_id: idOrNull(form.trip_id), contact_id: idOrNull(form.contact_id), notes: orNull(form.notes),
      })}
    >
      <Field label="What for"><input className="field" value={form.title} onChange={(e) => set('title', e.target.value)} placeholder="Skip bin, 6 cubic metres" autoFocus /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Amount (AUD)"><input className="field tabular-nums" inputMode="decimal" value={form.amount} onChange={(e) => set('amount', e.target.value)} placeholder="0.00" /></Field>
        <Field label="Date"><DateInput value={form.date} onChange={(v) => setForm((f) => ({ ...f, date: v, reimbursed_on: f.reimbursed_on && v ? followOn(v, f.reimbursed_on) : f.reimbursed_on }))} /></Field>
      </div>
      <Field label="Tax category">
        <select className="field" value={form.tax_category} onChange={(e) => set('tax_category', e.target.value)}>{TAX_CATEGORIES.map((t) => <option key={t}>{t}</option>)}</select>
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Paid by">
          <select className="field" value={form.paid_by} onChange={(e) => set('paid_by', e.target.value)}>
            <option value="">Nobody yet</option>
            {data.people.filter((p) => p.active).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </Field>
        <Field label="Paid back by">
          <select className="field" value={form.repaid_by} onChange={(e) => set('repaid_by', e.target.value as RepaidBy)}>
            {(Object.keys(REPAID_LABEL) as RepaidBy[]).map((k) => <option key={k} value={k}>{REPAID_LABEL[k]}</option>)}
          </select>
        </Field>
      </div>
      {(form.repaid_by === 'mum_estate' || form.repaid_by === 'future_rent') && (
        <Field label="Reimbursed on"><DateInput value={form.reimbursed_on} after={form.date} onChange={(v) => set('reimbursed_on', v)} /></Field>
      )}
      <div className="grid grid-cols-2 gap-3">
        <Field label="Paid to">
          <select className="field" value={form.contact_id} onChange={(e) => set('contact_id', e.target.value)}>
            <option value="">Not in Contacts</option>
            {contactOptions(data.contacts).map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
          </select>
        </Field>
        <Field label="Task">
          <select className="field" value={form.task_id} onChange={(e) => set('task_id', e.target.value)}>
            <option value="">None</option>
            {tasks.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
          </select>
        </Field>
        <Field label="Trip">
          <select className="field" value={form.trip_id} onChange={(e) => set('trip_id', e.target.value)}>
            <option value="">None</option>
            {data.trips.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
          </select>
        </Field>
      </div>
      <Field label="Notes"><textarea className="field min-h-20" value={form.notes} onChange={(e) => set('notes', e.target.value)} /></Field>
      {cost ? <Photos costId={cost.id} title="Receipts" /> : <p className="text-note text-muted">Add the receipt after saving.</p>}
    </EditPanel>
  )
}
