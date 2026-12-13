// One place that checks what may be written to each table. Routes and Claude's write tools both use it.
import { isIsoDate } from '../../shared/dates'
import { ITEM_OUTCOME_LABEL, AREA_STATUS_LABEL, DECISION_STATUS_LABEL, CONTACT_ROLES, DOC_KINDS, REPAID_LABEL, STATUS_LABEL, TASK_CATEGORIES, TAX_CATEGORIES } from '../../shared/types'

type Kind =
  | { t: 'text'; max: number; required?: boolean }
  | { t: 'date'; required?: boolean }
  | { t: 'int'; min?: number; max?: number; required?: boolean }
  | { t: 'enum'; values: readonly string[]; nullable?: boolean }
  | { t: 'ref'; required?: boolean }
  | { t: 'url' }

const text = (max = 2000, required = false): Kind => ({ t: 'text', max, required })
const date = (required = false): Kind => ({ t: 'date', required })

export const SCHEMAS: Record<string, Record<string, Kind>> = {
  tasks: {
    title: text(200, true),
    notes: text(8000),
    status: { t: 'enum', values: Object.keys(STATUS_LABEL) },
    category: { t: 'enum', values: TASK_CATEGORIES },
    priority: { t: 'enum', values: ['must', 'nice'], nullable: true },
    area_id: { t: 'ref' },
    trip_id: { t: 'ref' },
    parent_id: { t: 'ref' },
    milestone: { t: 'int', min: 0, max: 1 },
    start_date: date(),
    due_date: date(),
    duration_days: { t: 'int', min: 1, max: 365 },
  },
  areas: {
    name: text(120, true),
    kind: { t: 'enum', values: ['room', 'place'] },
    decision: text(2000),
    status: { t: 'enum', values: Object.keys(AREA_STATUS_LABEL) },
    notes: text(8000),
    sort_order: { t: 'int' },
  },
  trips: { title: text(120, true), start_date: date(true), end_date: date(true), purpose: text(4000), report: text(8000) },
  costs: {
    title: text(200, true),
    amount_cents: { t: 'int', min: 0, max: 100_000_000, required: true },
    date: date(true),
    paid_by: { t: 'ref' },
    repaid_by: { t: 'enum', values: Object.keys(REPAID_LABEL) },
    reimbursed_on: date(),
    tax_category: { t: 'enum', values: TAX_CATEGORIES },
    task_id: { t: 'ref' },
    trip_id: { t: 'ref' },
    contact_id: { t: 'ref' },
    notes: text(4000),
  },
  contacts: {
    name: text(120, true),
    kind: { t: 'enum', values: ['company', 'person'] },
    company_id: { t: 'ref' },
    organisation: text(120),
    role: { t: 'enum', values: CONTACT_ROLES, nullable: true },
    phone: text(40),
    email: text(200),
    website: { t: 'url' },
    notes: text(4000),
    owner_id: { t: 'ref' },
  },
  decisions: { title: text(200, true), detail: text(8000), status: { t: 'enum', values: Object.keys(DECISION_STATUS_LABEL) }, decided_on: date() },
  doc_links: { title: text(200, true), kind: { t: 'enum', values: DOC_KINDS }, url: { t: 'url' }, notes: text(2000) },
  items: {
    area_id: { t: 'ref', required: true },
    name: text(200, true),
    outcome: { t: 'enum', values: Object.keys(ITEM_OUTCOME_LABEL) },
    taker_id: { t: 'ref' },
    done: { t: 'int', min: 0, max: 1 },
    notes: text(4000),
    sort_order: { t: 'int' },
  },
  photos: { note: text(2000), area_id: { t: 'ref' }, task_id: { t: 'ref' }, cost_id: { t: 'ref' }, decision_id: { t: 'ref' }, item_id: { t: 'ref' } },
  project: { name: text(120, true), address: text(200, true), target_date: date(), outcome: { t: 'enum', values: ['undecided', 'sale', 'rent'] }, notes: text(4000) },
}

/** Clean a patch for a table: unknown fields are dropped, wrong values give an error message. */
export function clean(table: string, input: Record<string, unknown>, creating = false): { ok: true; data: Record<string, unknown> } | { ok: false; error: string } {
  const schema = SCHEMAS[table]
  const data: Record<string, unknown> = {}
  for (const [field, kind] of Object.entries(schema)) {
    if (!(field in input)) {
      if (creating && 'required' in kind && kind.required) return { ok: false, error: `${field} is required.` }
      continue
    }
    let v = input[field]
    if (v === '' || v === undefined) v = null
    switch (kind.t) {
      case 'text':
        if (v === null) {
          if (kind.required) return { ok: false, error: `${field} is required.` }
          break
        }
        if (typeof v !== 'string') return { ok: false, error: `${field} must be text.` }
        v = v.trim().slice(0, kind.max)
        if (kind.required && !v) return { ok: false, error: `${field} is required.` }
        break
      case 'date':
        if (v === null) {
          if (kind.required) return { ok: false, error: `${field} is required.` }
          break
        }
        if (!isIsoDate(v)) return { ok: false, error: `${field} must be a date (YYYY-MM-DD).` }
        break
      case 'int':
        if (v === null) {
          if (kind.required) return { ok: false, error: `${field} is required.` }
          break
        }
        if (typeof v === 'string' && /^-?\d+$/.test(v)) v = Number(v)
        if (typeof v !== 'number' || !Number.isInteger(v)) return { ok: false, error: `${field} must be a whole number.` }
        if ((kind.min !== undefined && v < kind.min) || (kind.max !== undefined && v > kind.max)) return { ok: false, error: `${field} is out of range.` }
        break
      case 'enum':
        if (v === null && kind.nullable) break
        if (typeof v !== 'string' || !kind.values.includes(v)) return { ok: false, error: `${field} must be one of: ${kind.values.join(', ')}.` }
        break
      case 'ref':
        if (v === null) {
          if (kind.required) return { ok: false, error: `${field} is required.` }
          break
        }
        if (typeof v === 'string' && /^\d+$/.test(v)) v = Number(v)
        if (typeof v !== 'number' || !Number.isInteger(v) || v < 0) return { ok: false, error: `${field} must be an id.` }
        break
      case 'url':
        if (v === null) break
        if (typeof v !== 'string' || !/^https?:\/\/\S+$/i.test(v.trim())) return { ok: false, error: `${field} must be a web link (https://…).` }
        v = v.trim().slice(0, 2000)
        break
    }
    data[field] = v
  }
  return { ok: true, data }
}
