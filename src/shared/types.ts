// Types shared by the Worker and the app. Change them here, not in two places.

export const CLAUDE_ID = 0

export const TASK_CATEGORIES = [
  'Coordination',
  'Admin and legal',
  'Clear-out',
  'Repairs',
  'Cleaning and garden',
  'Sale or lease',
  'Other',
] as const

export const TAX_CATEGORIES = [
  'Repairs and maintenance',
  'Capital improvements',
  'Cleaning, rubbish and disposal',
  'Gardening',
  'Travel',
  'Utilities, rates and insurance',
  'Agent and advertising fees',
  'Legal and admin',
  'Other',
] as const

export const CONTACT_ROLES = ['Agent', 'Trade', 'Charity', 'Council', 'Utility', 'Neighbour', 'Other'] as const
export const DOC_KINDS = ['Property', 'Insurance', 'Rates', 'Compliance', 'Agent', 'Contract', 'Other'] as const

export type TaskState = 'draft' | 'active' | 'rejected'
export type TaskStatus = 'todo' | 'in_progress' | 'waiting' | 'blocked' | 'done'
export type AreaStatus = 'not_started' | 'sorted' | 'cleared' | 'cleaned'
export type Outcome = 'undecided' | 'sale' | 'rent'
export const OUTCOME_LABEL: Record<Outcome, string> = { undecided: 'Not decided yet', sale: 'Sell', rent: 'Rent' }
/** What the target date means, for labels. */
export const TARGET_LABEL: Record<Outcome, string> = { undecided: 'ready by', sale: 'listing', rent: 'lease start' }
export type RepaidBy = 'not_set' | 'mum_estate' | 'future_rent' | 'shared'

export const STATUS_LABEL: Record<TaskStatus, string> = { todo: 'To do', in_progress: 'In progress', waiting: 'Waiting', blocked: 'Blocked', done: 'Done' }
export const AREA_STATUS_LABEL: Record<AreaStatus, string> = { not_started: 'Not started', sorted: 'Sorted', cleared: 'Cleared', cleaned: 'Cleaned' }
export const REPAID_LABEL: Record<RepaidBy, string> = {
  not_set: 'Not decided',
  mum_estate: "Reimbursed from Mum's estate",
  future_rent: 'Held against the rent or sale proceeds',
  shared: 'Shared between us',
}

interface Stamps {
  version: number
  created_by: number | null
  created_at: string
  last_edited_by: number | null
  last_edited_at: string | null
}

export interface Project {
  id: 1
  name: string
  address: string
  /** The date to be ready by: listing or lease start. A reference only; never moves task dates. */
  target_date: string | null
  outcome: Outcome
  notes: string | null
  version: number
}

export interface Person {
  id: number
  name: string
  username: string | null
  email: string | null
  is_admin: number
  active: number
  colour: string
  /** Set when the person has a photo (changes with each new one). */
  avatar_at: string | null
}

export interface Area extends Stamps {
  id: number
  name: string
  kind: 'room' | 'place'
  decision: string | null
  status: AreaStatus
  notes: string | null
  sort_order: number
}

export type ItemOutcome = 'undecided' | 'keep' | 'sell' | 'donate' | 'dump' | 'family'
export const ITEM_OUTCOME_LABEL: Record<ItemOutcome, string> = { undecided: 'Not decided', keep: 'Keep', sell: 'Sell', donate: 'Donate', dump: 'Dump', family: 'Family takes' }

/** A special item in a room or place that needs attention (not an inventory). */
export interface Item extends Stamps {
  id: number
  area_id: number
  name: string
  outcome: ItemOutcome
  /** Who in the family takes it, when the outcome is family. */
  taker_id: number | null
  done: number
  notes: string | null
  sort_order: number
}

export interface Trip extends Stamps {
  id: number
  title: string
  start_date: string
  end_date: string
  purpose: string | null
  report: string | null
  people: number[]
}

export interface Task extends Stamps {
  id: number
  title: string
  notes: string | null
  state: TaskState
  status: TaskStatus
  category: string
  priority: 'must' | 'nice' | null
  area_id: number | null
  trip_id: number | null
  /** The task this is part of (subtasks nest up to three levels; shared/tree.ts). */
  parent_id: number | null
  /** 1 = a moment (diamond on the Gantt at its due date), not a span of work. */
  milestone: number
  /** Order among its siblings on the Tasks page (set by dragging; see POST /tasks/:id/move). */
  sort_order: number
  start_date: string | null
  due_date: string | null
  duration_days: number
  source: 'person' | 'tracker' | 'claude' | 'checklist'
  accepted_by: number | null
  accepted_at: string | null
  done_by: number | null
  done_at: string | null
  owners: number[]
  depends_on: number[]
  contacts: number[]
}

export interface Cost extends Stamps {
  id: number
  title: string
  amount_cents: number
  date: string
  paid_by: number | null
  repaid_by: RepaidBy
  reimbursed_on: string | null
  tax_category: string
  task_id: number | null
  trip_id: number | null
  /** Who was paid: a company or a person in Contacts. */
  contact_id: number | null
  notes: string | null
}

export interface Contact extends Stamps {
  id: number
  name: string
  /** A company holds people; a person may belong to one (company_id). */
  kind: 'company' | 'person'
  company_id: number | null
  /** Copy of the company's name, kept for search. */
  organisation: string | null
  role: string | null
  phone: string | null
  email: string | null
  website: string | null
  notes: string | null
  owner_id: number | null
}

export interface Photo {
  id: number
  content_type: string
  size: number
  note: string | null
  area_id: number | null
  task_id: number | null
  cost_id: number | null
  decision_id: number | null
  item_id: number | null
  created_by: number | null
  created_at: string
  last_edited_by: number | null
  last_edited_at: string | null
}

export interface Decision extends Stamps {
  id: number
  title: string
  detail: string | null
  status: DecisionStatus
  /** When it was agreed or rejected. */
  decided_on: string | null
}

export type DecisionStatus = 'draft' | 'proposed' | 'agreed' | 'rejected'
export const DECISION_STATUS_LABEL: Record<DecisionStatus, string> = { draft: 'Draft', proposed: 'Proposed', agreed: 'Agreed', rejected: 'Rejected' }

export interface DocLink extends Stamps {
  id: number
  title: string
  kind: string
  url: string
  notes: string | null
}

export interface Me {
  id: number
  name: string
  username: string
  is_admin: boolean
  previous_visit_at: string | null
}

export interface Bootstrap {
  me: Me
  project: Project
  people: Person[]
  areas: Area[]
  trips: Trip[]
  tasks: Task[]
  costs: Cost[]
  contacts: Contact[]
  photos: Photo[]
  decisions: Decision[]
  links: DocLink[]
  items: Item[]
  /** Who connected Claude for its latest change to each record (from mcp_writes). */
  claude_via: { type: string; id: number; by: number | null }[]
}

/** Fields each PATCH may change. The Worker checks against these; the app's forms send only these. */
export const TASK_FIELDS = ['title', 'notes', 'status', 'category', 'priority', 'area_id', 'trip_id', 'parent_id', 'milestone', 'start_date', 'due_date', 'duration_days'] as const
export const AREA_FIELDS = ['name', 'kind', 'decision', 'status', 'notes', 'sort_order'] as const
export const TRIP_FIELDS = ['title', 'start_date', 'end_date', 'purpose', 'report'] as const
export const COST_FIELDS = ['title', 'amount_cents', 'date', 'paid_by', 'repaid_by', 'reimbursed_on', 'tax_category', 'task_id', 'trip_id', 'contact_id', 'notes'] as const
export const CONTACT_FIELDS = ['name', 'kind', 'company_id', 'organisation', 'role', 'phone', 'email', 'website', 'notes', 'owner_id'] as const
export const DECISION_FIELDS = ['title', 'detail', 'status', 'decided_on'] as const
export const LINK_FIELDS = ['title', 'kind', 'url', 'notes'] as const
export const PHOTO_FIELDS = ['note', 'area_id', 'task_id', 'cost_id', 'decision_id', 'item_id'] as const
export const ITEM_FIELDS = ['area_id', 'name', 'outcome', 'taker_id', 'done', 'notes', 'sort_order'] as const

/** A sign-in name: a short name (paul) or an email address. Always stored lowercase. */
export const isUsername = (u: string) => u.length <= 100 && /^(?:[a-z0-9._-]{2,32}|[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,})$/.test(u)
